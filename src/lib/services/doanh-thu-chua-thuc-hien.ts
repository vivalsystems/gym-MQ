import { db } from "../db";
import { addDays, addMonthsPeriod, diffDays, periodOf, periodRange, today } from "../dates";
import { ASSUMED_PAYMENT, REAL_PAYMENT } from "./payment";

/**
 * BR-30, ADR-013: doanh thu chưa thực hiện (tiền gói đã thu nhưng chưa cung cấp dịch vụ tương ứng).
 * Báo cáo quản trị đứng cạnh doanh thu thực thu (BR-17), không thay thế. Chỉ đọc, không lưu số phân bổ:
 * số tại mọi ngày chốt được tính lại từ đăng ký, phiếu thu, buổi PT và kỳ bảo lưu.
 */

/** Phần dữ liệu của một đăng ký cần cho phép phân bổ. Mọi ngày là 00:00 giờ VN. */
export type AccrualSub = {
  packageType: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  sessionsTotal: number | null;
  finalAmount: number;
};
type Range = { fromDate: Date; toDate: Date };

/** Số ngày bảo lưu đã trôi qua tính đến hết ngày `at` (các kỳ không chồng nhau, BR-18). */
function frozenDaysUntil(freezes: Range[], at: Date) {
  return freezes.reduce((s, f) => {
    const to = f.toDate < at ? f.toDate : at;
    return s + Math.max(0, diffDays(f.fromDate, to) + 1);
  }, 0);
}

/**
 * Giá trị dịch vụ đã cung cấp lũy kế của một đăng ký tính đến hết ngày `at`.
 * - Gói thời hạn: theo số ngày đã dùng / durationDays; ngày bảo lưu không tính là ngày đã dùng.
 * - Gói PT: theo số buổi DONE / sessionsTotal; hết hạn mà còn buổi thì phần còn lại ghi nhận hết (`lapsed`).
 * Làm tròn trên số LŨY KẾ, không làm tròn từng kỳ: cộng các kỳ luôn đúng bằng finalAmount.
 */
export function earnedUntil(sub: AccrualSub, doneSessions: Date[], freezes: Range[], at: Date) {
  const isPt = sub.packageType === "PT";
  const total = isPt ? (sub.sessionsTotal ?? 0) : sub.durationDays;
  const elapsed = isPt
    ? doneSessions.filter((d) => d < addDays(at, 1)).length
    : diffDays(sub.startDate, at) + 1 - frozenDaysUntil(freezes, at);
  const used = Math.min(total, Math.max(0, elapsed));
  const byUse = total > 0 ? Math.round((sub.finalAmount * used) / total) : 0;
  const ended = at >= sub.endDate;
  const earned = ended ? sub.finalAmount : byUse;
  return { used, total, earned, lapsed: earned - byUse };
}

/**
 * Tách chênh lệch đã thu / đã cung cấp. Doanh thu chưa thực hiện chỉ tính trên tiền ĐÃ THU;
 * gói còn nợ mà dịch vụ đã dùng vượt số đã trả thì phần vượt là khoản phải thu, không phải số âm.
 */
export function splitBalance(paid: number, earned: number) {
  return { deferred: Math.max(0, paid - earned), receivable: Math.max(0, earned - paid) };
}

const groupBy = <T extends { subscriptionId: number }>(rows: T[]) => {
  const m = new Map<number, T[]>();
  for (const r of rows) {
    const a = m.get(r.subscriptionId);
    if (a) a.push(r);
    else m.set(r.subscriptionId, [r]);
  }
  return m;
};

/** Ngày chốt của kỳ: ngày cuối tháng, riêng tháng hiện tại là hôm nay. */
export function closingDate(period: string) {
  const { lastDay } = periodRange(period);
  const t = today();
  return lastDay < t ? lastDay : t;
}

/** Báo cáo doanh thu chưa thực hiện của kỳ YYYY-MM (không quá tháng hiện tại), kèm `months` tháng gần nhất. BR-30 */
export async function deferredRevenueReport(period: string, months = 12) {
  const at = closingDate(period);
  const end = addDays(at, 1);
  const { from } = periodRange(period);
  // Đăng ký có phiếu giả định (BR-37) không có tiền thật nên đứng ngoài báo cáo; hủy phiếu giả định, thu thật thì vào lại.
  // Bốn truy vấn cố định, ghép trong bộ nhớ (ADR-009). Phiếu VOID coi như chưa từng thu, giống BR-17.
  const [subs, payments, sessions, freezes, cash] = await Promise.all([
    db.subscription.findMany({
      where: { status: { not: "CANCELLED" }, payments: { none: ASSUMED_PAYMENT } },
      select: {
        id: true, code: true, memberId: true, packageName: true, packageType: true, startDate: true, endDate: true,
        durationDays: true, sessionsTotal: true, finalAmount: true, member: { select: { fullName: true } },
      },
    }),
    db.payment.findMany({ where: { ...REAL_PAYMENT, paidAt: { lt: end } }, select: { subscriptionId: true, amount: true, paidAt: true } }),
    db.ptSession.findMany({ where: { OR: [{ status: "DONE" }, { status: "NO_SHOW", noShowCharged: true }], startAt: { lt: end } }, select: { subscriptionId: true, startAt: true } }),
    db.subscriptionFreeze.findMany({ where: { status: { not: "CANCELLED" } }, select: { subscriptionId: true, fromDate: true, toDate: true } }),
    // Tổng thu trong kỳ lấy độc lập từ phiếu thu (đúng số BR-17) để đối chiếu với tổng theo từng đăng ký
    db.payment.aggregate({ where: { ...REAL_PAYMENT, paidAt: { gte: from, lt: end } }, _sum: { amount: true } }),
  ]);
  const payBy = groupBy(payments), ptBy = groupBy(sessions), frBy = groupBy(freezes);

  // Các mốc chốt: ngày trước tháng đầu tiên, rồi ngày chốt của từng tháng; mốc cuối là `at`
  const periods = Array.from({ length: months }, (_, i) => addMonthsPeriod(period, i - months + 1));
  const marks = [addDays(periodRange(periods[0]).from, -1), ...periods.map(closingDate)];
  const totals = marks.map(() => ({ paid: 0, earned: 0, lapsed: 0, deferred: 0, receivable: 0 }));

  const rows = subs.map((s) => {
    const pays = payBy.get(s.id) ?? [], done = (ptBy.get(s.id) ?? []).map((p) => p.startAt), fr = frBy.get(s.id) ?? [];
    let last = { paid: 0, used: 0, total: 0, earned: 0, lapsed: 0, deferred: 0, receivable: 0 };
    marks.forEach((m, i) => {
      const next = addDays(m, 1);
      const paid = pays.reduce((a, p) => (p.paidAt < next ? a + p.amount : a), 0);
      const e = earnedUntil(s, done, fr, m);
      last = { paid, ...e, ...splitBalance(paid, e.earned) };
      const t = totals[i];
      t.paid += paid; t.earned += e.earned; t.lapsed += e.lapsed; t.deferred += last.deferred; t.receivable += last.receivable;
    });
    return { ...s, ...last };
  });

  const byMonth = periods.map((p, i) => ({
    period: p,
    cash: totals[i + 1].paid - totals[i].paid,
    earned: totals[i + 1].earned - totals[i].earned,
    lapsed: totals[i + 1].lapsed - totals[i].lapsed,
    deferred: totals[i + 1].deferred,
    receivable: totals[i + 1].receivable,
  }));
  const open = totals[months - 1], close = totals[months], cur = byMonth[months - 1];
  const cashBr17 = cash._sum.amount ?? 0;

  const pkg = new Map<string, { name: string; count: number; deferred: number; receivable: number }>();
  const openRows = rows.filter((r) => r.deferred > 0 || r.receivable > 0);
  for (const r of openRows) {
    const g = pkg.get(r.packageName) ?? { name: r.packageName, count: 0, deferred: 0, receivable: 0 };
    g.count++; g.deferred += r.deferred; g.receivable += r.receivable;
    pkg.set(r.packageName, g);
  }

  return {
    at,
    opening: { deferred: open.deferred, receivable: open.receivable },
    cash: cashBr17,
    earned: cur.earned,
    lapsed: cur.lapsed,
    closing: { deferred: close.deferred, receivable: close.receivable },
    /** Phải bằng 0: (đầu kỳ + thu theo BR-17 − thực hiện) − cuối kỳ, trên số thuần (chưa thực hiện − phải thu). */
    difference: open.deferred - open.receivable + cashBr17 - cur.earned - (close.deferred - close.receivable),
    byMonth,
    byPackage: [...pkg.values()].sort((a, b) => b.deferred - a.deferred),
    rows: openRows.sort((a, b) => b.deferred - a.deferred || b.receivable - a.receivable || a.id - b.id),
  };
}

/** Kỳ hợp lệ từ query string: YYYY-MM có thật, không ở tương lai; sai thì về tháng hiện tại. */
export function reportPeriod(v: unknown) {
  const cur = periodOf(today());
  return typeof v === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v) && v <= cur ? v : cur;
}
