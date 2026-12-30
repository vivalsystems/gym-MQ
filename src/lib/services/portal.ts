import { db } from "../db";
import { addDays, today } from "../dates";
import { coversClass } from "../package-access";
import { getNumber } from "../settings";
import { usableSubscriptions } from "./checkin";
import { paidMap, syncSubscriptionStatuses } from "./subscription";

// Dữ liệu cổng hội viên (BR-28). Mọi hàm nhận memberId của phiên đăng nhập và lọc theo đó ngay trong truy vấn.
// Chỉ chọn cột hội viên được xem: không trả ghi chú nội bộ, hoa hồng, nhân viên bán, tên hội viên khác.

/** Trang chính của hội viên: các gói dùng được hôm nay (gói đầu là gói tính khi check-in), lượt đang mở, lịch sắp tới. */
export async function memberCard(memberId: number, now: Date = new Date()) {
  await syncSubscriptionStatuses();
  const [packages, open, classes, pts] = await Promise.all([
    usableSubscriptions(memberId, now),
    db.checkIn.findFirst({ where: { memberId, checkOutAt: null, checkInAt: { gte: today() } }, select: { checkInAt: true } }),
    db.classBooking.findMany({
      where: { memberId, status: "BOOKED", session: { status: "SCHEDULED", endAt: { gt: now } } },
      select: { id: true, session: { select: { startAt: true, room: true, classType: { select: { name: true } }, trainer: { select: { fullName: true } } } } },
      orderBy: { session: { startAt: "asc" } },
      take: 5,
    }),
    db.ptSession.findMany({
      where: { memberId, status: "SCHEDULED", startAt: { gt: now } },
      select: { id: true, startAt: true, trainer: { select: { fullName: true } } },
      orderBy: { startAt: "asc" },
      take: 5,
    }),
  ]);
  const upcoming = [
    ...classes.map((b) => ({ key: `L${b.id}`, startAt: b.session.startAt, title: `Lớp ${b.session.classType.name}`, sub: `${b.session.trainer.fullName} · ${b.session.room}` })),
    ...pts.map((p) => ({ key: `P${p.id}`, startAt: p.startAt, title: "Buổi PT", sub: p.trainer.fullName })),
  ].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  return { packages, openSince: open?.checkInAt ?? null, upcoming };
}

/** Gói của tôi: đăng ký kèm số còn nợ, phiếu thu, lượt vào gần đây. */
export async function memberPackages(memberId: number) {
  await syncSubscriptionStatuses();
  const [subs, payments, checkIns] = await Promise.all([
    db.subscription.findMany({
      where: { memberId, status: { not: "CANCELLED" } },
      select: {
        id: true, code: true, packageName: true, startDate: true, endDate: true, status: true,
        sessionsTotal: true, sessionsUsed: true, finalAmount: true, trainer: { select: { fullName: true } },
      },
      orderBy: { startDate: "desc" },
    }),
    db.payment.findMany({
      where: { memberId, status: "VALID" },
      select: { id: true, code: true, paidAt: true, amount: true, method: true },
      orderBy: { paidAt: "desc" },
      take: 20,
    }),
    db.checkIn.findMany({ where: { memberId }, select: { id: true, checkInAt: true, checkOutAt: true }, orderBy: { checkInAt: "desc" }, take: 10 }),
  ]);
  const paid = await paidMap(subs.map((s) => s.id));
  return { subs: subs.map((s) => ({ ...s, debt: Math.max(0, s.finalAmount - (paid.get(s.id) ?? 0)) })), payments, checkIns };
}

/** Lớp hội viên có thể đặt trong SELF_BOOKING_DAYS_AHEAD ngày tới (BR-32). Chỉ trả số chỗ, không trả ai đã đặt. */
export async function memberClasses(memberId: number, now: Date = new Date()) {
  const [daysAhead, cancelHours] = await Promise.all([getNumber("SELF_BOOKING_DAYS_AHEAD", now), getNumber("SELF_CANCEL_HOURS", now)]);
  const until = addDays(today(), daysAhead + 1);
  // BR-38: gói của hội viên trong khoảng ngày hiển thị, để ẩn nút đặt ở lớp không thuộc gói. Quyền vẫn được kiểm lại khi đặt.
  const subs = await db.subscription.findMany({
    where: { memberId, status: { in: ["ACTIVE", "FROZEN"] }, startDate: { lt: until }, endDate: { gte: today() } },
    select: { startDate: true, endDate: true, gymAccess: true, classAccess: true },
  });
  const list = await db.classSession.findMany({
    where: { status: "SCHEDULED", startAt: { gt: now, lt: until } },
    select: {
      id: true, startAt: true, endAt: true, room: true, capacity: true,
      classType: { select: { id: true, name: true, color: true } },
      trainer: { select: { fullName: true } },
      bookings: { where: { memberId }, select: { id: true, status: true } },
      _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } },
    },
    orderBy: { startAt: "asc" },
  });
  return {
    daysAhead,
    cancelHours,
    classes: list.map(({ bookings, _count, ...c }) => {
      const mine = bookings.find((b) => b.status !== "CANCELLED");
      return {
        ...c,
        left: Math.max(0, c.capacity - _count.bookings),
        booking: mine ?? null,
        included: subs.some((s) => s.startDate <= c.startAt && c.startAt < addDays(s.endDate, 1) && coversClass(s, c.classType.id)),
        canCancel: mine?.status === "BOOKED" && c.startAt.getTime() - now.getTime() >= cancelHours * 3_600_000,
      };
    }),
  };
}
