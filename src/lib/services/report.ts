import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { addDays, addMonthsPeriod, periodOf, periodRange, today, vnParts } from "../dates";
import { getNumber } from "../settings";
import { ASSUMED_PAYMENT, REAL_PAYMENT } from "./payment";
import { paidMap, syncSubscriptionStatuses } from "./subscription";

/** Danh sách công nợ: đăng ký chưa hủy có finalAmount > đã thu. BR-04 */
export async function debtList(where: Prisma.SubscriptionWhereInput = {}) {
  const subs = await db.subscription.findMany({
    where: { ...where, status: { not: "CANCELLED" } },
    include: { member: true, package: true },
    orderBy: { startDate: "desc" },
  });
  const paid = await paidMap(subs.map((s) => s.id));
  return subs
    .map((s) => ({ ...s, paid: paid.get(s.id) ?? 0, debt: s.finalAmount - (paid.get(s.id) ?? 0) }))
    .filter((s) => s.debt > 0);
}

export async function expiringSoon() {
  const warnDays = await getNumber("EXPIRY_WARNING_DAYS");
  const t = today();
  return db.subscription.findMany({
    where: { status: "ACTIVE", endDate: { gte: t, lte: addDays(t, warnDays) } },
    include: { member: true, package: true },
    orderBy: { endDate: "asc" },
  });
}

export async function activeMemberCount() {
  const t = today();
  const rows = await db.subscription.findMany({
    where: { status: "ACTIVE", startDate: { lte: t }, endDate: { gte: t } },
    select: { memberId: true },
    distinct: ["memberId"],
  });
  return rows.length;
}

/** Doanh thu thực thu theo tháng, n tháng gần nhất. BR-17 */
export async function revenueByMonth(months = 6) {
  const current = periodOf(new Date());
  const firstPeriod = addMonthsPeriod(current, -(months - 1));
  const { from } = periodRange(firstPeriod);
  const payments = await db.payment.findMany({
    where: { ...REAL_PAYMENT, paidAt: { gte: from } },
    select: { amount: true, paidAt: true },
  });
  const subs = await db.subscription.findMany({
    where: { status: { not: "CANCELLED" }, createdAt: { gte: from } },
    select: { finalAmount: true, createdAt: true },
  });
  const result: { period: string; revenue: number; contract: number }[] = [];
  for (let i = 0; i < months; i++) result.push({ period: addMonthsPeriod(firstPeriod, i), revenue: 0, contract: 0 });
  for (const p of payments) {
    const r = result.find((x) => x.period === periodOf(p.paidAt));
    if (r) r.revenue += p.amount;
  }
  for (const s of subs) {
    const r = result.find((x) => x.period === periodOf(s.createdAt));
    if (r) r.contract += s.finalAmount;
  }
  return result;
}

export async function dashboardStats() {
  await syncSubscriptionStatuses();
  const t = today();
  const { from, to } = periodRange(periodOf(t));
  const [revAgg, assumedAgg, checkinsToday, activeMembers, debts, expiring, newMembers, recentCheckins] = await Promise.all([
    db.payment.aggregate({ where: { ...REAL_PAYMENT, paidAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { ...ASSUMED_PAYMENT, paidAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    db.checkIn.count({ where: { checkInAt: { gte: t, lt: addDays(t, 1) } } }),
    activeMemberCount(),
    debtList(),
    expiringSoon(),
    db.member.count({ where: { joinedAt: { gte: from, lt: to } } }),
    db.checkIn.findMany({
      where: { checkInAt: { gte: t } },
      include: { member: true },
      orderBy: { checkInAt: "desc" },
      take: 8,
    }),
  ]);
  return {
    revenueMonth: revAgg._sum.amount ?? 0,
    /** BR-37: không nằm trong revenueMonth */
    assumedMonth: assumedAgg._sum.amount ?? 0,
    checkinsToday,
    activeMembers,
    totalDebt: debts.reduce((s, d) => s + d.debt, 0),
    debtCount: debts.length,
    expiring,
    newMembers,
    recentCheckins,
  };
}

/** Báo cáo trong kỳ: doanh thu theo gói, theo phương thức; check-in theo khung giờ và thứ. */
export async function periodReport(period: string) {
  const { from, to } = periodRange(period);
  const paidAt = { gte: from, lt: to };
  // Tên gói lấy bằng truy vấn riêng: include qua khóa ngoại kép truyền từng cặp id, vượt giới hạn của SQLite khi tháng
  // có hơn khoảng 1.000 phiếu thu (ADR-014)
  const [payments, assumed, subs] = await Promise.all([
    db.payment.findMany({ where: { ...REAL_PAYMENT, paidAt }, select: { subscriptionId: true, amount: true, method: true } }),
    db.payment.aggregate({ where: { ...ASSUMED_PAYMENT, paidAt }, _sum: { amount: true }, _count: true }),
    db.subscription.findMany({ select: { id: true, packageName: true } }),
  ]);
  const packageOf = new Map(subs.map((s) => [s.id, s.packageName]));
  const byPackage = new Map<string, number>();
  const byMethod = new Map<string, number>();
  for (const p of payments) {
    const name = packageOf.get(p.subscriptionId) ?? "";
    byPackage.set(name, (byPackage.get(name) ?? 0) + p.amount);
    byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
  }
  const checkins = await db.checkIn.findMany({
    where: { checkInAt: { gte: from, lt: to } },
    select: { checkInAt: true },
  });
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
  const byWeekday = Array.from({ length: 7 }, (_, d) => ({ weekday: d, count: 0 }));
  for (const c of checkins) {
    const p = vnParts(c.checkInAt);
    byHour[p.hour].count++;
    byWeekday[p.weekday].count++;
  }
  const commissions = await db.commission.groupBy({
    by: ["employeeId", "type"],
    where: { period },
    _sum: { amount: true },
  });
  const newMembers = await db.member.count({ where: { joinedAt: { gte: from, lt: to } } });
  return {
    total: payments.reduce((s, p) => s + p.amount, 0),
    paymentCount: payments.length,
    /** BR-37: phiếu giả định, đứng ngoài mọi số doanh thu ở trên */
    assumed: { total: assumed._sum.amount ?? 0, count: assumed._count },
    byPackage: [...byPackage].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
    byMethod: [...byMethod].map(([method, amount]) => ({ method, amount })),
    byHour: byHour.filter((h) => h.hour >= 5 && h.hour <= 22),
    byWeekday,
    checkinCount: checkins.length,
    commissions,
    newMembers,
  };
}
