import { db, type Tx } from "../db";
import { addDays, periodOf, startOfDay } from "../dates";
import { getNumber } from "../settings";
import { findAccessSubscription } from "./checkin";
import { assertBiz, BusinessError } from "./errors";
import { lockRow, runTx } from "./concurrency";
import { appendMakeupTx } from "./pt-schedule";

/** BR-09: HLV có buổi lớp/PT khác chồng thời gian [start, end) hay không. */
export async function trainerBusy(
  tx: Tx | typeof db,
  trainerId: number,
  start: Date,
  end: Date,
  exclude?: { classId?: number; ptId?: number },
) {
  const cls = await tx.classSession.findFirst({
    where: {
      trainerId,
      status: { not: "CANCELLED" },
      startAt: { lt: end },
      endAt: { gt: start },
      id: exclude?.classId ? { not: exclude.classId } : undefined,
    },
  });
  if (cls) return true;
  // Buổi PT không lưu endAt: lấy các buổi bắt đầu trong khoảng [start - 4h, end) rồi so sánh.
  const pts = await tx.ptSession.findMany({
    where: {
      trainerId,
      status: { in: ["SCHEDULED", "DONE"] },
      startAt: { gte: new Date(start.getTime() - 4 * 3600_000), lt: end },
      id: exclude?.ptId ? { not: exclude.ptId } : undefined,
    },
  });
  return pts.some((p) => new Date(p.startAt.getTime() + p.durationMin * 60_000) > start);
}

export async function createClassSession(input: {
  classTypeId: number;
  trainerId: number;
  room: string;
  startAt: Date;
  endAt: Date;
  capacity: number;
}) {
  assertBiz(input.endAt > input.startAt, "Giờ kết thúc phải sau giờ bắt đầu");
  assertBiz(input.capacity > 0, "Sức chứa phải lớn hơn 0");
  return runTx(async (tx) => {
    // BR-09, BR-23: khóa HLV để hai lịch cùng giờ tạo đồng thời không cùng lọt qua kiểm tra trùng
    await lockRow(tx, "employee", input.trainerId);
    assertBiz(!(await trainerBusy(tx, input.trainerId, input.startAt, input.endAt)), "HLV đã có lịch trùng thời gian");
    return tx.classSession.create({ data: input });
  });
}

/** BR-10, BR-23: đặt chỗ lớp. Khóa dòng buổi lớp rồi mới đếm chỗ: không vượt sức chứa khi nhiều người đặt cùng lúc. */
export async function bookClass(sessionId: number, memberId: number) {
  return runTx((tx) => bookClassTx(tx, sessionId, memberId));
}

/**
 * BR-32: hội viên tự đặt chỗ trên cổng = BR-10 cộng thêm: lớp chưa bắt đầu, trong SELF_BOOKING_DAYS_AHEAD ngày tới,
 * không chồng giờ với lớp khác mình đã đặt. Lễ tân đặt hộ thì không bị các ràng buộc thêm này.
 */
export async function selfBookClass(sessionId: number, memberId: number, now: Date = new Date()) {
  const daysAhead = await getNumber("SELF_BOOKING_DAYS_AHEAD", now);
  return runTx((tx) =>
    bookClassTx(tx, sessionId, memberId, async (s) => {
      assertBiz(s.startAt > now, "Lớp đã bắt đầu, không đặt chỗ được nữa");
      assertBiz(s.startAt < addDays(startOfDay(now), daysAhead + 1), `Chỉ đặt trước tối đa ${daysAhead} ngày`);
      // BR-23: khóa hội viên (sau buổi lớp) để hai thẻ trình duyệt đặt hai lớp chồng giờ cùng lúc không cùng lọt qua
      await lockRow(tx, "member", memberId);
      const clash = await tx.classBooking.findFirst({
        where: { memberId, status: "BOOKED", sessionId: { not: s.id }, session: { status: "SCHEDULED", startAt: { lt: s.endAt }, endAt: { gt: s.startAt } } },
        include: { session: { include: { classType: true } } },
      });
      assertBiz(!clash, `Trùng giờ với lớp ${clash?.session.classType.name} anh/chị đã đặt`);
    }),
  );
}

/** BR-32: hội viên tự hủy chỗ của chính mình, muộn nhất SELF_CANCEL_HOURS giờ trước giờ lớp. */
export async function selfCancelBooking(bookingId: number, memberId: number, now: Date = new Date()) {
  const hours = await getNumber("SELF_CANCEL_HOURS", now);
  return runTx(async (tx) => {
    // Lọc theo memberId của phiên: đổi bookingId sang lượt của người khác thì như không tồn tại (BR-25, chống IDOR)
    const b = await tx.classBooking.findFirst({ where: { id: bookingId, memberId }, include: { session: true } });
    assertBiz(b, "Không tìm thấy lượt đặt chỗ");
    await lockRow(tx, "classSession", b.sessionId);
    assertBiz(b.session.startAt.getTime() - now.getTime() >= hours * 3_600_000, `Chỉ tự hủy được trước giờ lớp ít nhất ${hours} giờ. Vui lòng gọi lễ tân.`);
    const r = await tx.classBooking.updateMany({ where: { id: b.id, status: "BOOKED" }, data: { status: "CANCELLED" } });
    assertBiz(r.count === 1, "Lượt đặt chỗ này không còn hủy được");
    return b;
  });
}

type SessionRow = NonNullable<Awaited<ReturnType<Tx["classSession"]["findUnique"]>>>;

async function bookClassTx(tx: Tx, sessionId: number, memberId: number, extraRules?: (s: SessionRow) => Promise<void>) {
  await lockRow(tx, "classSession", sessionId);
  const s = await tx.classSession.findUnique({ where: { id: sessionId } });
  assertBiz(s && s.status === "SCHEDULED", "Buổi lớp không còn nhận đặt chỗ");
  await extraRules?.(s);
  const count = await tx.classBooking.count({
    where: { sessionId, status: { in: ["BOOKED", "ATTENDED"] } },
  });
  assertBiz(count < s.capacity, "Lớp đã đủ chỗ");
  if (!(await findAccessSubscription(memberId, s.startAt, tx, s.classTypeId))) {
    assertBiz(await findAccessSubscription(memberId, s.startAt, tx), "Hội viên không có gói còn hiệu lực vào ngày diễn ra lớp");
    const type = await tx.classType.findUniqueOrThrow({ where: { id: s.classTypeId } });
    throw new BusinessError(`Gói đang có không gồm lớp ${type.name}. Đăng ký thêm gói có lớp này để đặt chỗ.`); // BR-38
  }
  const existed = await tx.classBooking.findUnique({ where: { sessionId_memberId: { sessionId, memberId } } });
  if (existed) {
    assertBiz(existed.status === "CANCELLED", "Hội viên đã đặt chỗ lớp này");
    return tx.classBooking.update({ where: { id: existed.id }, data: { status: "BOOKED" } });
  }
  return tx.classBooking.create({ data: { sessionId, memberId } });
}

export async function setBookingStatus(bookingId: number, status: "ATTENDED" | "NO_SHOW" | "CANCELLED", expectSessionId?: number) {
  return runTx(async (tx) => {
    const b = await tx.classBooking.findUnique({ where: { id: bookingId }, select: { sessionId: true } });
    assertBiz(b, "Không tìm thấy lượt đặt chỗ");
    assertBiz(expectSessionId === undefined || b.sessionId === expectSessionId, "Lượt đặt chỗ không thuộc buổi lớp này");
    await lockRow(tx, "classSession", b.sessionId);
    return tx.classBooking.update({ where: { id: bookingId }, data: { status } });
  });
}

type PtSubRow = NonNullable<Awaited<ReturnType<Tx["subscription"]["findUnique"]>>>;

/** Điều kiện chung khi đặt hoặc dời một buổi PT: trong hạn gói, ngoài kỳ bảo lưu, HLV không trùng lịch (khóa HLV, BR-23). */
async function assertPtSlot(tx: Tx, sub: PtSubRow, trainerId: number, startAt: Date, durationMin: number, ptId?: number) {
  assertBiz(sub.status === "ACTIVE", "Gói PT không còn hiệu lực");
  // BR-01: hạn gói gồm cả ngày kết thúc
  assertBiz(startAt < addDays(sub.endDate, 1), "Thời gian vượt quá hạn sử dụng của gói");
  const ptDay = startOfDay(startAt);
  const frozen = await tx.subscriptionFreeze.findFirst({
    where: { subscriptionId: sub.id, status: { not: "CANCELLED" }, fromDate: { lte: ptDay }, toDate: { gte: ptDay } },
  });
  assertBiz(!frozen, "Ngày tập rơi vào thời gian bảo lưu của gói");
  const end = new Date(startAt.getTime() + durationMin * 60_000);
  await lockRow(tx, "employee", trainerId);
  assertBiz(!(await trainerBusy(tx, trainerId, startAt, end, { ptId })), "HLV đã có lịch trùng thời gian");
}

export async function createPtSession(input: { subscriptionId: number; startAt: Date; durationMin: number }) {
  return runTx(async (tx) => {
    // BR-23: khóa đăng ký (không xếp quá số buổi còn lại); HLV khóa trong assertPtSlot (không trùng giờ)
    await lockRow(tx, "subscription", input.subscriptionId);
    const sub = await tx.subscription.findUnique({ where: { id: input.subscriptionId } });
    assertBiz(sub && sub.packageType === "PT" && sub.trainerId, "Đăng ký không phải gói PT");
    assertBiz(sub.status === "ACTIVE", "Gói PT không còn hiệu lực");
    const scheduled = await tx.ptSession.count({ where: { subscriptionId: sub.id, status: "SCHEDULED" } });
    assertBiz(sub.sessionsUsed + scheduled < (sub.sessionsTotal ?? 0), "Đã xếp lịch hết số buổi còn lại của gói");
    await assertPtSlot(tx, sub, sub.trainerId, input.startAt, input.durationMin);
    return tx.ptSession.create({
      data: {
        subscriptionId: sub.id,
        memberId: sub.memberId,
        trainerId: sub.trainerId,
        startAt: input.startAt,
        durationMin: input.durationMin,
      },
    });
  });
}

/** Khóa đăng ký gói của buổi PT rồi đọc lại buổi: hai người cùng bấm thì người sau thấy trạng thái mới (BR-23). */
async function lockPt(tx: Tx, id: number, memberId?: number) {
  const head = await tx.ptSession.findFirst({ where: { id, memberId }, select: { subscriptionId: true } });
  assertBiz(head, "Không tìm thấy buổi PT");
  await lockRow(tx, "subscription", head.subscriptionId);
  const pt = await tx.ptSession.findUniqueOrThrow({ where: { id }, include: { subscription: true } });
  assertBiz(pt.status === "SCHEDULED", "Buổi PT đã được xử lý");
  return pt;
}

/** BR-33: dời một buổi PT chưa tập sang giờ khác, giữ nguyên HLV của buổi. */
export async function movePtSession(id: number, startAt: Date, expectSubscriptionId: number, now = new Date()) {
  return runTx(async (tx) => {
    const pt = await lockPt(tx, id);
    assertBiz(pt.subscriptionId === expectSubscriptionId, "Buổi PT không thuộc đăng ký này");
    assertBiz(startAt > now, "Giờ mới phải ở tương lai");
    await assertPtSlot(tx, pt.subscription, pt.trainerId, startAt, pt.durationMin, id);
    await tx.ptSession.update({ where: { id }, data: { startAt } });
    return { from: pt.startAt, to: startAt };
  });
}

/** Trừ một buổi vào gói và sinh hoa hồng PT; `share` = phần hoa hồng được hưởng (1 = đủ). Gọi khi đã khóa đăng ký. */
async function consumeSession(tx: Tx, pt: Awaited<ReturnType<typeof lockPt>>, share: number) {
  const sub = pt.subscription;
  const total = sub.sessionsTotal ?? 0;
  // Buổi của ngày cuối hạn thường được xác nhận sáng hôm sau, khi gói đã EXPIRED: vẫn tính, vì buổi nằm trong hạn gói
  assertBiz(sub.status !== "CANCELLED" && sub.sessionsUsed < total && pt.startAt < addDays(sub.endDate, 1), "Gói PT đã hết buổi hoặc hết hạn");
  const used = sub.sessionsUsed + 1;
  await tx.subscription.update({ where: { id: sub.id }, data: { sessionsUsed: used, status: used >= total ? "EXPIRED" : sub.status } });
  if (share <= 0) return;
  const unitPrice = Math.round(sub.finalAmount / total);
  const rate = (await getNumber("PT_COMMISSION_RATE", pt.startAt, tx)) * share;
  await tx.commission.create({
    data: {
      employeeId: pt.trainerId,
      type: "PT",
      period: periodOf(pt.startAt),
      baseAmount: unitPrice,
      rate,
      amount: Math.round(unitPrice * rate),
      ptSessionId: pt.id,
    },
  });
}

/** BR-11, BR-23: xác nhận buổi PT hoàn thành -> trừ buổi + sinh hoa hồng PT. Bấm hai lần chỉ trừ một buổi. */
export async function completePtSession(id: number) {
  return runTx(async (tx) => {
    const pt = await lockPt(tx, id);
    await consumeSession(tx, pt, 1);
    await tx.ptSession.update({ where: { id }, data: { status: "DONE" } });
  });
}

/**
 * BR-35: hội viên vắng không báo trước. Trừ một buổi nếu PT_NO_SHOW_CHARGE = 1; HLV đã giữ giờ nên được hưởng
 * PT_NO_SHOW_COMMISSION_SHARE phần hoa hồng của buổi. Tham số lấy theo ngày của buổi tập.
 */
export async function markPtNoShow(id: number, now = new Date()) {
  return runTx(async (tx) => {
    const pt = await lockPt(tx, id);
    assertBiz(pt.startAt <= now, "Chưa đến giờ tập, chưa thể ghi vắng");
    const charge = (await getNumber("PT_NO_SHOW_CHARGE", pt.startAt, tx)) === 1;
    if (charge) await consumeSession(tx, pt, await getNumber("PT_NO_SHOW_COMMISSION_SHARE", pt.startAt, tx));
    await tx.ptSession.update({ where: { id }, data: { status: "NO_SHOW", noShowCharged: charge } });
    // Không trừ buổi thì buổi đó còn trong gói: xếp bù nếu gói có lịch cố định
    return { charged: charge, makeupAt: charge ? null : await appendMakeupTx(tx, pt.subscriptionId, now) };
  });
}

/**
 * Hủy buổi PT, không trừ buổi; gói có lịch cố định thì tự xếp buổi bù vào cuối lịch (BR-33).
 * - MEMBER: hội viên báo nghỉ, phải trước giờ tập ít nhất PT_ABSENCE_NOTICE_HOURS giờ (BR-35).
 * - GYM: phòng gym hủy (HLV ốm, sự cố), lúc nào cũng được.
 * `memberId`: khi hội viên tự thao tác trên cổng, buổi của người khác coi như không tồn tại (BR-25).
 */
export async function cancelPtSession(id: number, by: "MEMBER" | "GYM", opts: { memberId?: number; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  return runTx(async (tx) => {
    const pt = await lockPt(tx, id, opts.memberId);
    if (by === "MEMBER") {
      const hours = await getNumber("PT_ABSENCE_NOTICE_HOURS", pt.startAt, tx);
      assertBiz(
        pt.startAt.getTime() - now.getTime() >= hours * 3_600_000,
        `Đã quá hạn báo nghỉ (trước giờ tập ít nhất ${hours} giờ). Nếu không đến, buổi này được tính là vắng.`,
      );
    }
    await tx.ptSession.update({ where: { id }, data: { status: "CANCELLED", note: by === "MEMBER" ? "Hội viên báo nghỉ" : "Phòng gym hủy" } });
    return { startAt: pt.startAt, makeupAt: await appendMakeupTx(tx, pt.subscriptionId, now) };
  });
}
