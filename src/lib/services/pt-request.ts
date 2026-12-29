import { db, type Tx } from "../db";
import { addDays, startOfDay } from "../dates";
import { fmtDate } from "../format";
import { decodeWeekdays, describePattern, encodeWeekdays, patternError, type PtPattern } from "../pt-pattern";
import { isUniqueViolation, lockRow, runTx } from "./concurrency";
import { assertBiz, BusinessError } from "./errors";
import { applyPatternTx, blockedText, planMessage, scheduleOptions } from "./pt-schedule";

/**
 * BR-34: yêu cầu lịch tập (docs/adr/ADR-015). Hội viên và lễ tân lần lượt đưa phương án khung giờ cho tới khi một bên đồng ý.
 *
 *   PENDING (chờ phòng gym) --đề nghị giờ khác--> OFFERED (chờ hội viên) --gửi lại giờ khác--> PENDING ...
 *   PENDING --lễ tân đồng ý--> ACCEPTED        OFFERED --hội viên đồng ý--> ACCEPTED
 *   PENDING, OFFERED --từ chối--> REJECTED | --hội viên rút--> WITHDRAWN | --gói bị hủy--> CLOSED
 *
 * Đồng ý = áp khung giờ (BR-33) trong cùng transaction. Bên đồng ý phải gửi kèm `version` đang xem: nếu phương án vừa bị
 * bên kia sửa thì từ chối, không chốt nhầm giờ. Khóa đăng ký gói trước khi đọc yêu cầu (BR-23).
 */
export type Side = "MEMBER" | "STAFF";
export type Actor = { side: Side; name: string };
/** Phía hội viên: memberId của phiên, mọi truy vấn lọc theo đó (BR-25). */
type Owner = { memberId?: number };
export type Proposal = { pattern: PtPattern; trainerId: number; fromDate: Date };

export const NOTE_MAX = 500;
const OPEN = ["PENDING", "OFFERED"];
const WAITING: Record<string, Side> = { PENDING: "STAFF", OFFERED: "MEMBER" };

const cleanNote = (note?: string | null) => {
  const n = note?.trim() || null;
  assertBiz(!n || n.length <= NOTE_MAX, `Ghi chú tối đa ${NOTE_MAX} ký tự`);
  return n;
};

async function checkProposal(tx: Tx, p: Proposal, sub: { endDate: Date }) {
  const err = patternError(p.pattern);
  assertBiz(!err, err ?? "");
  const t = await tx.employee.findUnique({ where: { id: p.trainerId } });
  assertBiz(t && t.position === "TRAINER" && t.status === "ACTIVE", "Chọn HLV đang làm việc");
  assertBiz(p.fromDate >= startOfDay(new Date()), "Ngày bắt đầu không được ở quá khứ");
  assertBiz(p.fromDate < addDays(sub.endDate, 1), "Ngày bắt đầu phải trong hạn gói");
  return {
    columns: {
      weekdays: encodeWeekdays(p.pattern.weekdays), startTime: p.pattern.startTime, durationMin: p.pattern.durationMin,
      trainerId: p.trainerId, fromDate: startOfDay(p.fromDate),
    },
    text: `${describePattern(p.pattern)}, HLV ${t.fullName}, từ ${fmtDate(p.fromDate)}`,
  };
}

/** Hội viên gửi yêu cầu mới. Mỗi gói chỉ có một yêu cầu đang mở. */
export async function submitRequest(input: { memberId: number; subscriptionId: number; actorName: string; note?: string | null } & Proposal) {
  const note = cleanNote(input.note);
  try {
    return await runTx(async (tx) => {
      await lockRow(tx, "subscription", input.subscriptionId);
      const sub = await tx.subscription.findFirst({ where: { id: input.subscriptionId, memberId: input.memberId } });
      assertBiz(sub && sub.packageType === "PT", "Không tìm thấy gói PT");
      assertBiz(sub.status === "ACTIVE", "Gói PT không còn hiệu lực hoặc đang bảo lưu");
      assertBiz(sub.sessionsUsed < (sub.sessionsTotal ?? 0), "Gói đã dùng hết số buổi");
      const { columns, text } = await checkProposal(tx, input, sub);
      return tx.ptScheduleRequest.create({
        data: {
          ...columns, subscriptionId: sub.id, memberId: sub.memberId, openSubscriptionId: sub.id,
          turns: { create: { side: "MEMBER", actorName: input.actorName, action: "PROPOSE", proposal: text, note } },
        },
      });
    });
  } catch (e) {
    if (isUniqueViolation(e, "openSubscriptionId")) throw new BusinessError("Gói này đang có một yêu cầu chưa chốt");
    throw e;
  }
}

async function lockOpen(tx: Tx, id: number, owner: Owner) {
  const head = await tx.ptScheduleRequest.findFirst({ where: { id, memberId: owner.memberId }, select: { subscriptionId: true } });
  assertBiz(head, "Không tìm thấy yêu cầu");
  await lockRow(tx, "subscription", head.subscriptionId);
  const r = await tx.ptScheduleRequest.findUniqueOrThrow({ where: { id }, include: { subscription: true, trainer: true } });
  assertBiz(OPEN.includes(r.status), "Yêu cầu này đã đóng");
  return r;
}
const CLOSED = { openSubscriptionId: null };

/** Đưa phương án khác. Chỉ bên đang tới lượt trả lời mới được đưa. */
export async function counterRequest(id: number, actor: Actor, version: number, p: Proposal, note?: string | null, owner: Owner = {}) {
  const n = cleanNote(note);
  return runTx(async (tx) => {
    const r = await lockOpen(tx, id, owner);
    assertBiz(WAITING[r.status] === actor.side, "Đang chờ bên kia trả lời");
    assertBiz(r.version === version, "Yêu cầu vừa thay đổi, vui lòng tải lại trang");
    const { columns, text } = await checkProposal(tx, p, r.subscription);
    return tx.ptScheduleRequest.update({
      where: { id },
      data: {
        ...columns, version: { increment: 1 }, status: actor.side === "STAFF" ? "OFFERED" : "PENDING",
        turns: { create: { side: actor.side, actorName: actor.name, action: "PROPOSE", proposal: text, note: n } },
      },
    });
  });
}

/** Đồng ý phương án đang nằm trên bàn: chốt và sinh buổi tập ngay. */
export async function acceptRequest(id: number, actor: Actor, version: number, note?: string | null, owner: Owner = {}, now = new Date()) {
  const n = cleanNote(note);
  return runTx(async (tx) => {
    const r = await lockOpen(tx, id, owner);
    assertBiz(WAITING[r.status] === actor.side, "Đang chờ bên kia trả lời");
    assertBiz(r.version === version, "Phương án vừa thay đổi, vui lòng tải lại trang rồi xem lại");
    const pattern = requestPattern(r);
    const plan = await applyPatternTx(tx, { subscriptionId: r.subscriptionId, pattern, trainerId: r.trainerId, fromDate: r.fromDate, now });
    await tx.ptScheduleRequest.update({
      where: { id },
      data: {
        status: "ACCEPTED", ...CLOSED,
        turns: { create: { side: actor.side, actorName: actor.name, action: "ACCEPT", proposal: `${describePattern(pattern)}, HLV ${r.trainer.fullName}`, note: [n, planMessage(plan)].filter(Boolean).join("\n") } },
      },
    });
    return { ...plan, subscriptionId: r.subscriptionId };
  });
}

/** Lễ tân từ chối (bắt buộc lý do) hoặc hội viên rút yêu cầu. */
export async function closeRequest(id: number, actor: Actor, note?: string | null, owner: Owner = {}) {
  const n = cleanNote(note);
  assertBiz(actor.side === "MEMBER" || (n && n.length >= 3), "Nhập lý do từ chối");
  return runTx(async (tx) => {
    await lockOpen(tx, id, owner);
    const reject = actor.side === "STAFF";
    return tx.ptScheduleRequest.update({
      where: { id },
      data: {
        status: reject ? "REJECTED" : "WITHDRAWN", ...CLOSED,
        turns: { create: { side: actor.side, actorName: actor.name, action: reject ? "REJECT" : "WITHDRAW", note: n } },
      },
    });
  });
}

/** Trao đổi bằng ghi chú, không đổi phương án. Hai bên đều gửi được khi yêu cầu còn mở. */
export async function addNote(id: number, actor: Actor, note: string, owner: Owner = {}) {
  const n = cleanNote(note);
  assertBiz(n, "Nhập nội dung ghi chú");
  return runTx(async (tx) => {
    await lockOpen(tx, id, owner);
    await tx.ptScheduleRequest.update({
      where: { id }, data: { turns: { create: { side: actor.side, actorName: actor.name, action: "NOTE", note: n } } },
    });
  });
}

/** Hủy đăng ký gói thì đóng luôn yêu cầu đang mở. */
export async function closeForCancelledSubTx(tx: Tx, subscriptionId: number) {
  const r = await tx.ptScheduleRequest.findUnique({ where: { openSubscriptionId: subscriptionId } });
  if (!r) return;
  await tx.ptScheduleRequest.update({
    where: { id: r.id },
    data: { status: "CLOSED", ...CLOSED, turns: { create: { side: "STAFF", actorName: "Hệ thống", action: "CLOSE", note: "Đăng ký gói đã bị hủy" } } },
  });
}

export function requestPattern(r: { weekdays: string; startTime: string; durationMin: number }): PtPattern {
  return { weekdays: decodeWeekdays(r.weekdays), startTime: r.startTime, durationMin: r.durationMin };
}

/** Số yêu cầu đang chờ phòng gym trả lời (nhãn trên menu). */
export const pendingRequestCount = () => db.ptScheduleRequest.count({ where: { status: "PENDING" } });

const VIEW = { trainer: { select: { fullName: true } }, turns: { orderBy: { id: "asc" as const } } };

/** Yêu cầu cho trang lễ tân: mọi yêu cầu đang mở (chờ phòng gym trước), và các yêu cầu đã đóng gần đây. */
export async function staffRequests() {
  const include = { ...VIEW, member: { select: { fullName: true, phone: true, code: true } }, subscription: { select: { code: true, packageName: true, sessionsTotal: true, sessionsUsed: true, endDate: true } } };
  const [open, closed] = await Promise.all([
    db.ptScheduleRequest.findMany({ where: { status: { in: OPEN } }, include, orderBy: { createdAt: "asc" } }),
    db.ptScheduleRequest.findMany({ where: { status: { notIn: OPEN } }, include, orderBy: { updatedAt: "desc" }, take: 10 }),
  ]);
  return { open: open.sort((a, b) => Number(a.status !== "PENDING") - Number(b.status !== "PENDING")), closed };
}

/** Kiểm tra phương án đang nằm trên bàn: HLV rảnh hay vướng, gợi ý HLV và giờ khác. */
export async function requestFit(r: { subscriptionId: number; trainerId: number; fromDate: Date; weekdays: string; startTime: string; durationMin: number }) {
  try {
    const o = await scheduleOptions({ target: { subscriptionId: r.subscriptionId }, pattern: requestPattern(r), fromDate: r.fromDate, trainerId: r.trainerId });
    const mine = o.trainers.find((t) => t.id === r.trainerId);
    const isFree = (t: (typeof o.trainers)[number]) => t.missing === 0 && t.blocked.length === 0;
    const free = !!mine && isFree(mine);
    const out = [
      !mine ? "HLV này không còn rảnh khung giờ này"
      : free ? `HLV rảnh, xếp đủ ${o.count} buổi`
      : `Xếp được ${mine.scheduled}/${o.count} buổi trong hạn gói${mine.blocked.length ? `. Ngày vướng: ${blockedText(mine.blocked)}` : ""}`,
    ];
    if (!free) {
      const others = o.trainers.filter((t) => t.id !== r.trainerId && isFree(t)).map((t) => t.fullName);
      if (others.length) out.push(`HLV khác rảnh khung này: ${others.join(", ")}`);
      if (o.otherTimes.length) out.push(`Giờ khác HLV này rảnh: ${o.otherTimes.join(", ")}`);
    }
    return { free, text: `${out.join(". ")}.` };
  } catch (e) {
    if (e instanceof BusinessError) return { free: false, text: e.message };
    throw e;
  }
}

/** Trang Lịch PT của cổng hội viên: gói PT còn buổi, buổi sắp tới, yêu cầu gần đây của chính hội viên (BR-25). */
export async function memberPtView(memberId: number, now = new Date()) {
  const [subs, sessions, requests] = await Promise.all([
    db.subscription.findMany({
      where: { memberId, packageType: "PT", status: "ACTIVE" },
      select: { id: true, code: true, packageName: true, startDate: true, endDate: true, sessionsTotal: true, sessionsUsed: true, trainerId: true, ptWeekdays: true, ptStartTime: true, ptDurationMin: true, trainer: { select: { fullName: true } } },
      orderBy: { id: "asc" },
    }),
    db.ptSession.findMany({
      where: { memberId, OR: [{ status: "SCHEDULED", startAt: { gt: now } }, { status: "NO_SHOW", noShowCharged: true, startAt: { gt: addDays(now, -30) } }] },
      select: { id: true, startAt: true, durationMin: true, status: true, note: true, trainer: { select: { fullName: true } } },
      orderBy: { startAt: "asc" },
    }),
    db.ptScheduleRequest.findMany({ where: { memberId }, include: VIEW, orderBy: { id: "desc" }, take: 5 }),
  ]);
  return {
    subs: subs.filter((s) => (s.sessionsTotal ?? 0) > s.sessionsUsed),
    upcoming: sessions.filter((s) => s.status === "SCHEDULED"),
    charged: sessions.filter((s) => s.status === "NO_SHOW"),
    requests,
  };
}
