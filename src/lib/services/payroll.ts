import { db } from "../db";
import { periodRange } from "../dates";
import { getNumber } from "../settings";
import { assertBiz } from "./errors";

/** Tính (hoặc tính lại) bảng lương kỳ YYYY-MM ở trạng thái DRAFT. BR-14, BR-15, BR-16 */
export async function computePayroll(period: string) {
  assertBiz(/^\d{4}-\d{2}$/.test(period), "Kỳ lương không hợp lệ (YYYY-MM)");
  const { from, to, lastDay } = periodRange(period);

  return db.$transaction(async (tx) => {
    const existing = await tx.payroll.findUnique({ where: { period } });
    assertBiz(!existing || existing.status === "DRAFT", "Bảng lương kỳ này đã duyệt, không thể tính lại");

    // Tham số lấy tại ngày cuối kỳ
    const standardDays = await getNumber("STANDARD_WORK_DAYS", lastDay, tx);
    const bonusMax = await getNumber("ATTENDANCE_BONUS", lastDay, tx);
    const bonusDeduct = await getNumber("ATTENDANCE_BONUS_DEDUCT_PER_LATE", lastDay, tx);

    const payroll = existing
      ? await tx.payroll.update({ where: { id: existing.id }, data: { standardDays } })
      : await tx.payroll.create({ data: { period, standardDays } });
    await tx.payrollItem.deleteMany({ where: { payrollId: payroll.id } });

    const employees = await tx.employee.findMany({
      where: { status: "ACTIVE", startDate: { lt: to } },
      orderBy: { code: "asc" },
    });

    for (const e of employees) {
      const att = await tx.attendance.groupBy({
        by: ["status"],
        where: { employeeId: e.id, workDate: { gte: from, lt: to } },
        _count: { _all: true },
      });
      const cnt = (s: string) => att.find((a) => a.status === s)?._count._all ?? 0;
      const lateCount = cnt("LATE");
      const workDays = cnt("PRESENT") + lateCount;

      const com = await tx.commission.groupBy({
        by: ["type"],
        where: { employeeId: e.id, period },
        _sum: { amount: true },
      });
      const sumCom = (t: string) => com.find((c) => c.type === t)?._sum.amount ?? 0;

      // Ngày công tính lương không vượt ngày công chuẩn; ngày làm vượt là làm thêm, ngoài phạm vi MVP
      const paidDays = Math.min(workDays, standardDays);
      const salaryByDays = Math.round((e.baseSalary * paidDays) / standardDays);
      const attendanceBonus =
        workDays === 0 || cnt("ABSENT") > 0 ? 0 : Math.max(0, bonusMax - lateCount * bonusDeduct);
      const saleCommission = sumCom("SALE");
      const ptCommission = sumCom("PT");

      await tx.payrollItem.create({
        data: {
          payrollId: payroll.id,
          employeeId: e.id,
          baseSalary: e.baseSalary,
          workDays,
          salaryByDays,
          allowance: e.allowance,
          saleCommission,
          ptCommission,
          lateCount,
          attendanceBonus,
          netPay: salaryByDays + e.allowance + saleCommission + ptCommission + attendanceBonus,
        },
      });
    }
    return payroll;
  });
}

export async function approvePayroll(period: string) {
  const p = await db.payroll.findUnique({ where: { period } });
  assertBiz(p, "Chưa lập bảng lương kỳ này");
  assertBiz(p.status === "DRAFT", "Bảng lương đã duyệt");
  return db.payroll.update({ where: { period }, data: { status: "APPROVED", approvedAt: new Date() } });
}
