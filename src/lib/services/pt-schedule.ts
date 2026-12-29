import { db, type Tx } from "../db";
import { addDays, startOfDay, toDateInput } from "../dates";
import { fmtDate } from "../format";
import { encodeWeekdays, patternError, slotOn, subPattern, type PtPattern } from "../pt-pattern";
import { getNumber } from "../settings";
import { lockRow, runTx } from "./concurrency";
import { assertBiz } from "./errors";

/**
 * BR-33: lịch PT cố định (docs/adr/ADR-015). Từ một khung giờ (các thứ + giờ) sinh đủ số buổi còn lại của gói.
 *
 * - Ngày trong khung bị vướng (HLV hoặc hội viên có lịch khác, đang bảo lưu, buổi đã hủy) thì bỏ qua, ghi vào `blocked`,
 *   và buổi đó dời sang ngày kế tiếp của khung. Hết hạn gói mà vẫn thiếu thì báo `missing`.
 * - Đổi khung giờ giữa khóa: buổi đã tập và buổi sắp diễn ra trong PT_ABSENCE_NOTICE_HOURS giờ giữ nguyên; các buổi
 *   chưa tập còn lại được SỬA TẠI CHỖ (giữ id) thay vì hủy rồi tạo mới.
 *
 * Khóa (BR-23): đăng ký trước, HLV sau, cùng thứ tự với createPtSession.
 */
export type Blocked = { at: Date; reason: string };
type Interval = { s: number; e: number };
type Client = Tx | typeof db;

const HOUR = 3_600_000;
/** Buổi PT không lưu giờ kết thúc: lùi mốc dưới 4 giờ khi truy vấn, như trainerBusy (BR-09). */
const LOOKBACK = 4 * HOUR;
const clash = (list: Interval[] | undefined, s: number, e: number) => (list ?? []).some((b) => b.s < e && b.e > s);

const subInclude = { freezes: { where: { status: { not: "CANCELLED" } } }, ptSessions: true } as const;
async function loadSub(client: Client, id: number) {
  return client.subscription.findUnique({ where: { id }, include: subInclude });
}
type SubRow = NonNullable<Awaited<ReturnType<typeof loadSub>>>;

/** Dữ liệu đầu vào của một lần xếp lịch, chưa gắn với HLV hay khung giờ nào. */
type Need = {
  from: Date;
  /** Mốc trên, không gồm (00:00 của ngày sau ngày hết hạn) */
  until: Date;
  count: number;
  now: Date;
  memberId: number | null;
  /** Buổi sẽ được xếp lại: không tính là lịch bận */
  movable: SubRow["ptSessions"];
  freezes: { fromDate: Date; toDate: Date }[];
  /** Ngày đã có buổi giữ nguyên của chính gói này */
  ownDays: Set<string>;
  cancelledStarts: Set<number>;
};

async function needOf(client: Client, sub: SubRow, fromDate: Date, now: Date): Promise<Need> {
  const notice = await getNumber("PT_ABSENCE_NOTICE_HOURS", now, client);
  const from = startOfDay(fromDate > now ? fromDate : now);
  const cutoff = Math.max(startOfDay(fromDate).getTime(), now.getTime() + notice * HOUR);
  const scheduled = sub.ptSessions.filter((p) => p.status === "SCHEDULED").sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  const movable = scheduled.filter((p) => p.startAt.getTime() >= cutoff);
  const kept = scheduled.filter((p) => p.startAt.getTime() < cutoff);
  return {
    from,
    until: addDays(sub.endDate, 1),
    count: (sub.sessionsTotal ?? 0) - sub.sessionsUsed - kept.length,
    now,
    memberId: sub.memberId,
    movable,
    freezes: sub.freezes,
    ownDays: new Set([...kept, ...sub.ptSessions.filter((p) => p.status === "DONE" || p.status === "NO_SHOW")].map((p) => toDateInput(p.startAt))),
    cancelledStarts: new Set(sub.ptSessions.filter((p) => p.status === "CANCELLED").map((p) => p.startAt.getTime())),
  };
}

/** Lịch bận của các HLV và của hội viên trong khoảng: ba truy vấn cố định dù xét bao nhiêu HLV, khung giờ (ADR-009). */
async function loadBusy(client: Client, need: Need, trainerIds: number[]) {
  const lo = new Date(need.from.getTime() - LOOKBACK);
  const skip = need.movable.map((p) => p.id);
  const [classes, pts, bookings] = await Promise.all([
    client.classSession.findMany({
      where: { trainerId: { in: trainerIds }, status: { not: "CANCELLED" }, startAt: { lt: need.until }, endAt: { gt: need.from } },
      select: { trainerId: true, startAt: true, endAt: true },
    }),
    client.ptSession.findMany({
      where: {
        OR: [{ trainerId: { in: trainerIds } }, ...(need.memberId ? [{ memberId: need.memberId }] : [])],
        status: { in: ["SCHEDULED", "DONE"] }, startAt: { gte: lo, lt: need.until }, id: { notIn: skip },
      },
      select: { trainerId: true, memberId: true, startAt: true, durationMin: true },
    }),
    need.memberId
      ? client.classBooking.findMany({
          where: { memberId: need.memberId, status: "BOOKED", session: { status: "SCHEDULED", startAt: { lt: need.until }, endAt: { gt: need.from } } },
          select: { session: { select: { startAt: true, endAt: true } } },
        })
      : [],
  ]);
  const trainer = new Map<number, Interval[]>(trainerIds.map((id) => [id, []]));
  const member: Interval[] = bookings.map((b) => ({ s: b.session.startAt.getTime(), e: b.session.endAt.getTime() }));
  for (const c of classes) trainer.get(c.trainerId)?.push({ s: c.startAt.getTime(), e: c.endAt.getTime() });
  for (const p of pts) {
    const iv = { s: p.startAt.getTime(), e: p.startAt.getTime() + p.durationMin * 60_000 };
    trainer.get(p.trainerId)?.push(iv);
    if (p.memberId === need.memberId) member.push(iv);
  }
  return { trainer, member };
}

/** Xếp `need.count` buổi theo khung giờ. Hàm thuần, không chạm CSDL. */
function buildPlan(need: Need, p: PtPattern, trainerId: number, busy: Awaited<ReturnType<typeof loadBusy>>) {
  // Buổi đang nhờ người khác dạy thay (BR-27) và vẫn đúng giờ cũ: giữ, dù HLV phụ trách bận giờ đó
  const covered = new Set(need.movable.filter((x) => x.originalTrainerId === trainerId && x.durationMin === p.durationMin).map((x) => x.startAt.getTime()));
  const slots: Date[] = [];
  const blocked: Blocked[] = [];
  for (let day = need.from; day < need.until && slots.length < need.count; day = addDays(day, 1)) {
    const at = slotOn(day, p);
    if (!at || at <= need.now) continue;
    const s = at.getTime(), e = s + p.durationMin * 60_000;
    const reason =
      need.freezes.some((f) => f.fromDate <= day && f.toDate >= day) ? "gói đang bảo lưu"
      : need.ownDays.has(toDateInput(day)) ? "ngày này đã có buổi tập"
      : need.cancelledStarts.has(s) ? "buổi này đã hủy trước đó"
      : clash(busy.trainer.get(trainerId), s, e) && !covered.has(s) ? "HLV có lịch khác"
      : clash(busy.member, s, e) ? "hội viên có lịch khác"
      : null;
    if (reason) blocked.push({ at, reason });
    else slots.push(at);
  }
  return { slots, blocked, missing: Math.max(0, need.count - slots.length) };
}

export type PlanResult = { scheduled: number; blocked: Blocked[]; missing: number; firstAt: Date | null; lastAt: Date | null };

/** Câu tóm tắt kết quả xếp lịch cho lễ tân và hội viên. */
export function planMessage(r: PlanResult) {
  const out = [`Đã xếp ${r.scheduled} buổi`];
  if (r.firstAt && r.lastAt) out[0] += ` (${fmtDate(r.firstAt)} – ${fmtDate(r.lastAt)})`;
  if (r.blocked.length) out.push(`${r.blocked.length} ngày bị vướng, đã dời sang ngày kế tiếp của khung: ${blockedText(r.blocked)}`);
  if (r.missing) out.push(`Còn ${r.missing} buổi chưa xếp được trước ngày hết hạn gói`);
  return out.join(". ");
}
export const blockedText = (list: Blocked[]) => list.map((b) => `${fmtDate(b.at)} (${b.reason})`).join(", ");

async function assertTrainer(tx: Tx, id: number) {
  const t = await tx.employee.findUnique({ where: { id } });
  assertBiz(t && t.position === "TRAINER" && t.status === "ACTIVE", "HLV phụ trách phải là HLV đang làm việc");
}

/** Áp khung giờ cho một gói PT trong transaction có sẵn (bán gói, đổi khung giờ, đồng ý yêu cầu, bảo lưu). */
export async function applyPatternTx(
  tx: Tx,
  input: {
    subscriptionId: number; pattern: PtPattern; trainerId: number; fromDate: Date; now?: Date;
    /** Bán gói: phải xếp đủ số buổi trong hạn, thiếu thì từ chối */
    requireFull?: boolean;
    /** Bảo lưu: chấp nhận gói FROZEN và trường hợp không còn ngày nào để xếp */
    internal?: boolean;
  },
): Promise<PlanResult> {
  const { pattern: p, trainerId } = input;
  const now = input.now ?? new Date();
  const err = patternError(p);
  assertBiz(!err, err ?? "");
  await lockRow(tx, "subscription", input.subscriptionId);
  const sub = await loadSub(tx, input.subscriptionId);
  assertBiz(sub && sub.packageType === "PT", "Đăng ký không phải gói PT");
  assertBiz(sub.status === "ACTIVE" || (input.internal && sub.status === "FROZEN"), "Gói PT không còn hiệu lực hoặc đang bảo lưu");
  await assertTrainer(tx, trainerId);
  await lockRow(tx, "employee", trainerId);

  const need = await needOf(tx, sub, input.fromDate > sub.startDate ? input.fromDate : sub.startDate, now);
  assertBiz(need.count > 0 || input.internal, "Gói không còn buổi nào để xếp lịch");
  const { slots, blocked, missing } = buildPlan(need, p, trainerId, await loadBusy(tx, need, [trainerId]));
  assertBiz(slots.length > 0 || input.internal, "Khung giờ này không còn ngày nào xếp được trong hạn gói");
  assertBiz(
    !input.requireFull || missing === 0,
    `Khung giờ này chỉ xếp được ${slots.length}/${need.count} buổi trong hạn gói. Chọn thêm thứ trong tuần, giờ khác hoặc HLV khác.`,
  );

  for (const [i, old] of need.movable.entries()) {
    if (!slots[i]) {
      await tx.ptSession.update({ where: { id: old.id }, data: { status: "CANCELLED", note: "Đổi khung giờ: không còn ngày trong hạn gói" } });
      continue;
    }
    const same = old.startAt.getTime() === slots[i].getTime() && old.durationMin === p.durationMin && (old.trainerId === trainerId || old.originalTrainerId === trainerId);
    if (same) continue;
    await tx.ptSession.update({
      where: { id: old.id },
      data: { startAt: slots[i], durationMin: p.durationMin, trainerId, originalTrainerId: null, substituteReason: null },
    });
  }
  const extra = slots.slice(need.movable.length);
  if (extra.length) {
    await tx.ptSession.createMany({
      data: extra.map((startAt) => ({ subscriptionId: sub.id, memberId: sub.memberId, trainerId, startAt, durationMin: p.durationMin })),
    });
  }
  await tx.subscription.update({
    where: { id: sub.id },
    data: { trainerId, ptWeekdays: encodeWeekdays(p.weekdays), ptStartTime: p.startTime, ptDurationMin: p.durationMin },
  });
  return { scheduled: slots.length, blocked, missing, firstAt: slots[0] ?? null, lastAt: slots.at(-1) ?? null };
}

export function setFixedSchedule(input: Omit<Parameters<typeof applyPatternTx>[1], "internal" | "requireFull">) {
  return runTx((tx) => applyPatternTx(tx, input));
}

/** Xếp lại theo khung giờ đang có sau khi hạn gói thay đổi (bảo lưu). Gói xếp từng buổi thì không làm gì. */
export async function reapplyPatternTx(tx: Tx, subscriptionId: number, fromDate: Date) {
  const sub = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
  const pattern = subPattern(sub);
  if (!pattern || !sub.trainerId) return null;
  return applyPatternTx(tx, { subscriptionId, pattern, trainerId: sub.trainerId, fromDate, internal: true });
}

/** Sau khi một buổi bị hủy: xếp buổi bù vào cuối lịch cố định. Trả về giờ buổi bù, null nếu không có khung hoặc hết hạn. */
export async function appendMakeupTx(tx: Tx, subscriptionId: number, now: Date) {
  const sub = await loadSub(tx, subscriptionId);
  const pattern = sub && subPattern(sub);
  if (!sub || !pattern || !sub.trainerId || sub.status !== "ACTIVE") return null;
  await lockRow(tx, "employee", sub.trainerId);
  const scheduled = sub.ptSessions.filter((p) => p.status === "SCHEDULED");
  if (sub.sessionsUsed + scheduled.length >= (sub.sessionsTotal ?? 0)) return null;
  const last = Math.max(now.getTime(), ...scheduled.map((p) => p.startAt.getTime()));
  const need = { ...(await needOf(tx, sub, addDays(sub.endDate, 1), now)), from: startOfDay(new Date(last)), count: 1 };
  // needOf với mốc sau ngày hết hạn: mọi buổi đang có đều được giữ nguyên, chỉ tìm ngày trống cho buổi bù
  const { slots } = buildPlan(need, pattern, sub.trainerId, await loadBusy(tx, need, [sub.trainerId]));
  if (!slots[0]) return null;
  await tx.ptSession.create({
    data: { subscriptionId, memberId: sub.memberId, trainerId: sub.trainerId, startAt: slots[0], durationMin: pattern.durationMin, note: "Buổi bù" },
  });
  return slots[0];
}

export type TrainerOption = { id: number; fullName: string; scheduled: number; blocked: Blocked[]; missing: number };
export type ScheduleOptions = {
  count: number;
  /** HLV xếp được ít nhất một buổi, người rảnh trọn khung đứng trước */
  trainers: TrainerOption[];
  /** Giờ khác cùng các thứ đã chọn mà HLV đang chọn rảnh trọn khung */
  otherTimes: string[];
};

const OFFSETS = [-60, 60, -120, 120, -180, 180];
const DAY_FROM = 5 * 60, DAY_TO = 22 * 60;

/** Gợi ý HLV còn rảnh khung giờ và giờ khác của HLV đang chọn. Dùng cho cả lễ tân và cổng hội viên. */
export async function scheduleOptions(input: {
  target: { subscriptionId: number } | { packageId: number; memberId: number | null };
  pattern: PtPattern; fromDate: Date; trainerId?: number | null; now?: Date;
}): Promise<ScheduleOptions> {
  const err = patternError(input.pattern);
  assertBiz(!err, err ?? "");
  const now = input.now ?? new Date();
  let need: Need;
  if ("subscriptionId" in input.target) {
    const sub = await loadSub(db, input.target.subscriptionId);
    assertBiz(sub && sub.packageType === "PT", "Đăng ký không phải gói PT");
    need = await needOf(db, sub, input.fromDate > sub.startDate ? input.fromDate : sub.startDate, now);
    assertBiz(need.count > 0, "Gói không còn buổi nào để xếp lịch");
  } else {
    const pkg = await db.package.findUnique({ where: { id: input.target.packageId } });
    assertBiz(pkg && pkg.type === "PT", "Chọn gói PT trước");
    const from = startOfDay(input.fromDate);
    need = {
      from, until: addDays(from, pkg.durationDays), count: pkg.sessions ?? 0, now, memberId: input.target.memberId,
      movable: [], freezes: [], ownDays: new Set(), cancelledStarts: new Set(),
    };
  }
  const trainers = await db.employee.findMany({
    where: { position: "TRAINER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" },
  });
  const busy = await loadBusy(db, need, trainers.map((t) => t.id));
  const list = trainers
    .map((t) => {
      const r = buildPlan(need, input.pattern, t.id, busy);
      return { ...t, scheduled: r.slots.length, blocked: r.blocked, missing: r.missing };
    })
    .filter((t) => t.scheduled > 0)
    .sort((a, b) => a.missing - b.missing || a.blocked.length - b.blocked.length);

  const [h, m] = input.pattern.startTime.split(":").map(Number);
  const otherTimes = !input.trainerId ? [] : OFFSETS.map((o) => h * 60 + m + o)
    .filter((t) => t >= DAY_FROM && t + input.pattern.durationMin <= DAY_TO)
    .map((t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`)
    .filter((startTime) => {
      const r = buildPlan(need, { ...input.pattern, startTime }, input.trainerId!, busy);
      return r.slots.length > 0 && r.blocked.length === 0 && r.missing === 0;
    })
    .slice(0, 3).sort();
  return { count: need.count, trainers: list, otherTimes };
}
