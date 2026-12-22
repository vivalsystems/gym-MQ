import { db, type Tx } from "../db";
import { addDays, periodOf, startOfDay } from "../dates";
import { getNumber } from "../settings";
import { findAccessSubscription } from "./checkin";
import { assertBiz } from "./errors";
import { lockRow, runTx } from "./concurrency";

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
  const sub = await findAccessSubscription(memberId, s.startAt, tx);
  assertBiz(sub, "Hội viên không có gói còn hiệu lực vào ngày diễn ra lớp");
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

export async function createPtSession(input: { subscriptionId: number; startAt: Date; durationMin: number }) {
  return runTx(async (tx) => {
    // BR-23: khóa đăng ký (không xếp quá số buổi còn lại); HLV khóa bên dưới (không trùng giờ)
    await lockRow(tx, "subscription", input.subscriptionId);
    const sub = await tx.subscription.findUnique({ where: { id: input.subscriptionId }, include: { package: true } });
    assertBiz(sub && sub.packageType === "PT" && sub.trainerId, "Đăng ký không phải gói PT");
    assertBiz(sub.status === "ACTIVE", "Gói PT không còn hiệu lực");
    const scheduled = await tx.ptSession.count({ where: { subscriptionId: sub.id, status: "SCHEDULED" } });
    assertBiz(sub.sessionsUsed + scheduled < (sub.sessionsTotal ?? 0), "Đã xếp lịch hết số buổi còn lại của gói");
    assertBiz(input.startAt <= sub.endDate, "Thời gian vượt quá hạn sử dụng của gói");
    const ptDay = startOfDay(input.startAt);
    const frozen = await tx.subscriptionFreeze.findFirst({
      where: { subscriptionId: sub.id, status: { not: "CANCELLED" }, fromDate: { lte: ptDay }, toDate: { gte: ptDay } },
    });
    assertBiz(!frozen, "Ngày tập rơi vào thời gian bảo lưu của gói");
    const end = new Date(input.startAt.getTime() + input.durationMin * 60_000);
    await lockRow(tx, "employee", sub.trainerId);
    assertBiz(!(await trainerBusy(tx, sub.trainerId, input.startAt, end)), "HLV đã có lịch trùng thời gian");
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

/** BR-11, BR-23: xác nhận buổi PT hoàn thành -> trừ buổi + sinh hoa hồng PT. Bấm hai lần chỉ trừ một buổi. */
export async function completePtSession(id: number) {
  return runTx(async (tx) => {
    const head = await tx.ptSession.findUnique({ where: { id }, select: { subscriptionId: true } });
    assertBiz(head, "Không tìm thấy buổi PT");
    await lockRow(tx, "subscription", head.subscriptionId);
    const pt = await tx.ptSession.findUniqueOrThrow({ where: { id }, include: { subscription: true } });
    assertBiz(pt.status === "SCHEDULED", "Buổi PT đã được xử lý");
    const sub = pt.subscription;
    const total = sub.sessionsTotal ?? 0;
    assertBiz(sub.status === "ACTIVE" && sub.sessionsUsed < total, "Gói PT đã hết buổi hoặc hết hạn");

    const used = sub.sessionsUsed + 1;
    await tx.subscription.update({
      where: { id: sub.id },
      data: { sessionsUsed: used, status: used >= total ? "EXPIRED" : "ACTIVE" },
    });
    await tx.ptSession.update({ where: { id }, data: { status: "DONE" } });

    const unitPrice = Math.round(sub.finalAmount / total);
    const rate = await getNumber("PT_COMMISSION_RATE", pt.startAt, tx);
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
  });
}

export async function setPtStatus(id: number, status: "CANCELLED" | "NO_SHOW") {
  // Cập nhật có điều kiện: không ghi đè buổi vừa được người khác xác nhận hoàn thành (BR-23)
  const r = await db.ptSession.updateMany({ where: { id, status: "SCHEDULED" }, data: { status } });
  assertBiz(r.count === 1, "Chỉ cập nhật được buổi đang ở trạng thái đã lên lịch");
  return db.ptSession.findUniqueOrThrow({ where: { id } });
}
