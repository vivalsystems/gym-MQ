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

    // Gom số liệu cả kỳ bằng 2 truy vấn groupBy theo nhân viên, không truy vấn lặp cho từng người (chống N+1, ADR-009).
    // Số truy vấn cố định dù phòng gym có 10 hay 200 nhân viên.
    const ids = employees.map((e) => e.id);
    const [attRows, comRows] = await Promise.all([
      tx.attendance.groupBy({
        by: ["employeeId", "status"],
        where: { employeeId: { in: ids }, workDate: { gte: from, lt: to } },
        _count: { _all: true },
      }),
      tx.commission.groupBy({
        by: ["employeeId", "type"],
        where: { employeeId: { in: ids }, period },
        _sum: { amount: true },
      }),
    ]);

    const items = employees.map((e) => {
      const cnt = (st: string) => attRows.find((a) => a.employeeId === e.id && a.status === st)?._count._all ?? 0;
      const sumCom = (t: string) => comRows.find((c) => c.employeeId === e.id && c.type === t)?._sum.amount ?? 0;
      const lateCount = cnt("LATE");
      const workDays = cnt("PRESENT") + lateCount;

      // Ngày công tính lương không vượt ngày công chuẩn; ngày làm vượt là làm thêm, ngoài phạm vi MVP
      const paidDays = Math.min(workDays, standardDays);
      const salaryByDays = Math.round((e.baseSalary * paidDays) / standardDays);
      const attendanceBonus =
        workDays === 0 || cnt("ABSENT") > 0 ? 0 : Math.max(0, bonusMax - lateCount * bonusDeduct);
      const saleCommission = sumCom("SALE");
      const ptCommission = sumCom("PT");
      return {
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
      };
    });
    if (items.length) await tx.payrollItem.createMany({ data: items });
    return payroll;
  });
}

export async function approvePayroll(period: string) {
  const p = await db.payroll.findUnique({ where: { period } });
  assertBiz(p, "Chưa lập bảng lương kỳ này");
  assertBiz(p.status === "DRAFT", "Bảng lương đã duyệt");
  return db.payroll.update({ where: { period }, data: { status: "APPROVED", approvedAt: new Date() } });
}
