import { db } from "../db";
import type { Prisma } from "@/generated/prisma/client";
import { addDays, periodRange, startOfDay } from "../dates";
import { getNumber } from "../settings";
import { assertBiz } from "./errors";

/**
 * BR-40: hội viên đánh giá buổi tập và người dạy (docs/adr/ADR-019-danh-gia-buoi-tap.md).
 * - Chỉ người có mặt ở lớp (ATTENDED) hoặc đã tập xong buổi PT (DONE), mỗi buổi một phiếu, sửa được trong hạn.
 * - Quản lý xem đủ, kể cả tên hội viên. HLV chỉ xem số tổng hợp và nhận xét không kèm tên, ngày, buổi nào.
 */
export type FeedbackKind = "CLASS" | "PT";
export const FEEDBACK_KINDS = ["CLASS", "PT"] as const;
export const COMMENT_MAX = 500;
/** Từ mức này trở xuống là điểm thấp, tô đỏ để quản lý để ý. Quy ước hiển thị, không phải tham số nghiệp vụ. */
export const LOW_RATING = 2;

export type RatableSession = {
  kind: FeedbackKind;
  id: number;
  title: string;
  trainerName: string;
  startAt: Date;
  feedback: { sessionRating: number; trainerRating: number; comment: string | null } | null;
};

const MINE = { select: { sessionRating: true, trainerRating: true, comment: true } } as const;
/** Buổi tập từ ngày này trở đi còn đánh giá được: tính tròn ngày, buổi cách đây đúng N ngày vẫn còn hạn. */
const windowStart = async (now: Date) => addDays(startOfDay(now), -(await getNumber("FEEDBACK_WINDOW_DAYS", now)));

/** Các buổi hội viên đã tập và còn trong hạn đánh giá, mới nhất trước. */
export async function ratableSessions(memberId: number, now = new Date()): Promise<RatableSession[]> {
  const from = await windowStart(now);
  const [classes, pts] = await Promise.all([
    db.classBooking.findMany({
      where: { memberId, status: "ATTENDED", session: { startAt: { gte: from }, endAt: { lte: now }, status: { not: "CANCELLED" } } },
      select: { id: true, feedback: MINE, session: { select: { startAt: true, classType: { select: { name: true } }, trainer: { select: { fullName: true } } } } },
    }),
    db.ptSession.findMany({
      where: { memberId, status: "DONE", startAt: { gte: from, lte: now } },
      select: { id: true, startAt: true, feedback: MINE, trainer: { select: { fullName: true } } },
    }),
  ]);
  return [
    ...classes.map((b) => ({ kind: "CLASS" as const, id: b.id, title: `Lớp ${b.session.classType.name}`, trainerName: b.session.trainer.fullName, startAt: b.session.startAt, feedback: b.feedback })),
    ...pts.map((p) => ({ kind: "PT" as const, id: p.id, title: "Buổi PT", trainerName: p.trainer.fullName, startAt: p.startAt, feedback: p.feedback })),
  ].sort((a, b) => b.startAt.getTime() - a.startAt.getTime());
}

/** Gửi hoặc sửa phiếu. `memberId` lấy từ phiên đăng nhập; buổi của người khác coi như không tồn tại (BR-25, BR-28). */
export async function submitFeedback(input: {
  memberId: number;
  kind: FeedbackKind;
  id: number;
  sessionRating: number;
  trainerRating: number;
  comment: string | null;
  now?: Date;
}) {
  const { memberId, kind, id, now = new Date() } = input;
  for (const r of [input.sessionRating, input.trainerRating]) assertBiz(Number.isInteger(r) && r >= 1 && r <= 5, "Chọn từ 1 đến 5 sao");
  const comment = input.comment?.trim() || null;
  assertBiz((comment?.length ?? 0) <= COMMENT_MAX, `Nhận xét tối đa ${COMMENT_MAX} ký tự`);

  let trainerId: number, sessionAt: Date;
  if (kind === "CLASS") {
    const b = await db.classBooking.findFirst({ where: { id, memberId }, select: { status: true, session: { select: { trainerId: true, startAt: true, endAt: true, status: true } } } });
    assertBiz(b, "Không tìm thấy buổi tập");
    assertBiz(b.status === "ATTENDED" && b.session.status !== "CANCELLED" && b.session.endAt <= now, "Chỉ đánh giá được lớp đã tập xong");
    ({ trainerId, startAt: sessionAt } = b.session);
  } else {
    const p = await db.ptSession.findFirst({ where: { id, memberId }, select: { status: true, trainerId: true, startAt: true } });
    assertBiz(p, "Không tìm thấy buổi tập");
    assertBiz(p.status === "DONE" && p.startAt <= now, "Chỉ đánh giá được buổi PT đã hoàn thành");
    ({ trainerId, startAt: sessionAt } = p);
  }
  assertBiz(sessionAt >= (await windowStart(now)), "Đã quá hạn đánh giá buổi tập này");

  const data = { sessionRating: input.sessionRating, trainerRating: input.trainerRating, comment };
  const key = kind === "CLASS" ? { bookingId: id } : { ptSessionId: id };
  return db.feedback.upsert({ where: key, create: { ...key, ...data, memberId, trainerId, sessionAt }, update: data });
}

/** Điểm danh sửa lại thành Vắng thì phiếu không còn được tính. */
const COUNTED: Prisma.FeedbackWhereInput = { OR: [{ booking: { status: "ATTENDED" } }, { ptSession: { status: "DONE" } }] };
const PT_LABEL = "Buổi PT";

type Rating = { sessionRating: number; trainerRating: number };
type LowBy = (r: Rating) => boolean;
const lowSession: LowBy = (r) => r.sessionRating <= LOW_RATING;
const lowTrainer: LowBy = (r) => r.trainerRating <= LOW_RATING;
const isLow: LowBy = (r) => lowSession(r) || lowTrainer(r);
function summary(rows: Rating[], low: LowBy = isLow) {
  const avg = (f: (r: (typeof rows)[number]) => number) => (rows.length ? rows.reduce((s, r) => s + f(r), 0) / rows.length : 0);
  return { count: rows.length, session: avg((r) => r.sessionRating), trainer: avg((r) => r.trainerRating), low: rows.filter(low).length };
}

/** Báo cáo của quản lý: các phiếu của buổi tập trong tháng, gộp theo người dạy và theo lớp. */
export async function feedbackReport(period: string) {
  const { from, to } = periodRange(period);
  const list = await db.feedback.findMany({
    where: { AND: [COUNTED, { sessionAt: { gte: from, lt: to } }] },
    select: {
      id: true, sessionAt: true, sessionRating: true, trainerRating: true, comment: true, trainerId: true,
      member: { select: { id: true, code: true, fullName: true } },
      trainer: { select: { fullName: true } },
      booking: { select: { session: { select: { classType: { select: { name: true } } } } } },
    },
    orderBy: [{ sessionAt: "desc" }, { id: "desc" }],
  });
  const rows = list.map(({ booking, trainer, ...f }) => ({ ...f, trainerName: trainer.fullName, className: booking ? `Lớp ${booking.session.classType.name}` : PT_LABEL, low: isLow(f) }));
  const group = (key: (r: (typeof rows)[number]) => string, name: (r: (typeof rows)[number]) => string, low: LowBy) => {
    const m = new Map<string, typeof rows>();
    for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return [...m].map(([k, rs]) => ({ key: k, name: name(rs[0]), ...summary(rs, low) }));
  };
  return {
    total: summary(rows),
    byTrainer: group((r) => String(r.trainerId), (r) => r.trainerName, lowTrainer).sort((a, b) => a.trainer - b.trainer || b.count - a.count),
    byClass: group((r) => r.className, (r) => r.className, lowSession).sort((a, b) => a.session - b.session || b.count - a.count),
    rows,
  };
}

/**
 * Phần HLV được xem về chính mình, từ trước đến nay. Chưa đủ số hội viên tối thiểu thì chỉ trả về số người:
 * lớp ít người mà hiện điểm là đoán ra ai chấm. Nhận xét xếp theo chữ cái, không theo thời gian, cũng vì lý do đó.
 */
export async function trainerFeedback(trainerId: number, now = new Date()) {
  const [minMembers, rows] = await Promise.all([
    getNumber("FEEDBACK_MIN_MEMBERS", now),
    db.feedback.findMany({ where: { AND: [COUNTED, { trainerId }] }, select: { memberId: true, sessionRating: true, trainerRating: true, comment: true } }),
  ]);
  const members = new Set(rows.map((r) => r.memberId)).size;
  if (members === 0 || members < minMembers) return { minMembers, members, result: null };
  const { count, session, trainer } = summary(rows);
  const comments = rows.flatMap((r) => (r.comment ? [r.comment] : [])).sort((a, b) => a.localeCompare(b, "vi"));
  return { minMembers, members, result: { count, session, trainer, comments } };
}
