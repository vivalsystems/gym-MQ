import { db, type Tx } from "../db";
import { lockRow, runTx } from "./concurrency";
import { assertBiz } from "./errors";

/**
 * BR-39: hội viên nhắn phòng gym theo loại việc, lễ tân trả lời khi rảnh (docs/adr/ADR-018). Không phải chat trực tuyến.
 *
 * `waitingSince` là nguồn duy nhất cho biết tin nào đang chờ: có giá trị từ lúc hội viên gửi tin chưa được trả lời,
 * về NULL khi phòng gym trả lời. Hội viên nhắn thêm khi đang chờ thì giữ mốc cũ, nên thời gian chờ không bị tính lại.
 */
export const BODY_MAX = 1000;
/** Chống gửi tràn: số cuộc trao đổi đang chờ trả lời của một hội viên. Giới hạn kỹ thuật, không phải tham số nghiệp vụ. */
export const MAX_WAITING = 5;

const cleanBody = (body: string) => {
  const b = body.trim();
  assertBiz(b, "Nhập nội dung tin");
  assertBiz(b.length <= BODY_MAX, `Nội dung tối đa ${BODY_MAX} ký tự`);
  return b;
};
const MESSAGES = { messages: { orderBy: { id: "asc" as const } } };

export async function createContact(input: { memberId: number; actorName: string; kind: string; body: string }) {
  const body = cleanBody(input.body);
  return runTx(async (tx) => {
    await lockRow(tx, "member", input.memberId);
    const waiting = await tx.contactThread.count({ where: { memberId: input.memberId, waitingSince: { not: null } } });
    assertBiz(waiting < MAX_WAITING, `Anh/chị đang có ${waiting} tin chờ trả lời. Vui lòng nhắn thêm vào tin đã gửi.`);
    return tx.contactThread.create({
      data: { memberId: input.memberId, kind: input.kind, waitingSince: new Date(), messages: { create: { side: "MEMBER", actorName: input.actorName, body } } },
      include: MESSAGES,
    });
  });
}

async function lockThread(tx: Tx, id: number, memberId?: number) {
  await lockRow(tx, "contactThread", id);
  const t = await tx.contactThread.findFirst({ where: { id, memberId }, include: MESSAGES });
  assertBiz(t, "Không tìm thấy tin này");
  return t;
}

/** Hội viên nhắn thêm. memberId lấy từ phiên (BR-25). */
export async function memberReply(id: number, member: { id: number; fullName: string }, text: string) {
  const body = cleanBody(text);
  return runTx(async (tx) => {
    const t = await lockThread(tx, id, member.id);
    await tx.contactThread.update({
      where: { id },
      data: { waitingSince: t.waitingSince ?? new Date(), messages: { create: { side: "MEMBER", actorName: member.fullName, body } } },
    });
  });
}

/** `seenId`: tin cuối mà nhân viên đang thấy. Có tin mới hơn (hội viên nhắn thêm, đồng nghiệp vừa trả lời) thì phải xem lại. */
async function lockSeen(tx: Tx, id: number, seenId: number) {
  const t = await lockThread(tx, id);
  assertBiz(t.messages.at(-1)?.id === seenId, "Vừa có tin mới trong cuộc trao đổi này. Vui lòng xem lại rồi gửi lần nữa.");
  return t;
}

export async function staffReply(id: number, actorName: string, text: string, seenId: number) {
  const body = cleanBody(text);
  return runTx(async (tx) => {
    await lockSeen(tx, id, seenId);
    await tx.contactThread.update({ where: { id }, data: { waitingSince: null, memberUnread: true, messages: { create: { side: "STAFF", actorName, body } } } });
  });
}

/** Tin nhắn thêm kiểu "cảm ơn" thì bỏ khỏi danh sách chờ mà không cần trả lời. Tin chưa được trả lời lần nào thì không bỏ qua được. */
export async function skipReply(id: number, seenId: number) {
  return runTx(async (tx) => {
    const t = await lockSeen(tx, id, seenId);
    assertBiz(t.messages.some((m) => m.side === "STAFF"), "Tin này chưa được trả lời lần nào, cần trả lời hội viên");
    await tx.contactThread.update({ where: { id }, data: { waitingSince: null } });
  });
}

/** Số cuộc trao đổi chờ phòng gym trả lời (menu, Việc hôm nay). */
export const waitingContactCount = () => db.contactThread.count({ where: { waitingSince: { not: null } } });

export const waitingContacts = (take: number) =>
  db.contactThread.findMany({
    where: { waitingSince: { not: null } }, orderBy: { waitingSince: "asc" }, take,
    select: { id: true, kind: true, waitingSince: true, member: { select: { fullName: true } } },
  });

const STAFF_VIEW = {
  ...MESSAGES,
  member: {
    select: {
      id: true, code: true, fullName: true, phone: true,
      subscriptions: { where: { status: { in: ["ACTIVE", "FROZEN"] } }, select: { id: true, packageName: true, endDate: true, status: true }, orderBy: { endDate: "desc" as const } },
    },
  },
};

/** Trang của lễ tân: tin chờ lâu nhất trước, và các tin đã trả lời gần đây. */
export async function staffContacts() {
  const [waiting, answered] = await Promise.all([
    db.contactThread.findMany({ where: { waitingSince: { not: null } }, include: STAFF_VIEW, orderBy: { waitingSince: "asc" }, take: 50 }),
    db.contactThread.findMany({ where: { waitingSince: null }, include: STAFF_VIEW, orderBy: { updatedAt: "desc" }, take: 20 }),
  ]);
  return { waiting, answered };
}

export const memberContacts = (memberId: number) =>
  db.contactThread.findMany({ where: { memberId }, include: MESSAGES, orderBy: { updatedAt: "desc" }, take: 20 });

export const unreadReplyCount = (memberId: number) => db.contactThread.count({ where: { memberId, memberUnread: true } });

/** Hội viên đã mở trang xem trả lời. Không đổi updatedAt để thứ tự danh sách giữ nguyên. */
export async function markRepliesSeen(memberId: number) {
  const rows = await db.contactThread.findMany({ where: { memberId, memberUnread: true }, select: { id: true, updatedAt: true } });
  for (const r of rows) await db.contactThread.updateMany({ where: { id: r.id, updatedAt: r.updatedAt }, data: { memberUnread: false, updatedAt: r.updatedAt } });
}

/** "5 phút", "3 giờ", "2 ngày". */
export function waitedText(since: Date, now: Date) {
  const min = Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60_000));
  return min < 60 ? `${min} phút` : min < 1440 ? `${Math.floor(min / 60)} giờ` : `${Math.floor(min / 1440)} ngày`;
}
