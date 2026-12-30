"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { fmtPeriod } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { run, type ActionState } from "@/lib/action";
import { approvePayroll, computePayroll } from "@/lib/services/payroll";

export async function computePayrollAction(fixedPeriod: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const period = fixedPeriod ?? String(fd.get("period") ?? "");
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.payrollCompute);
    await computePayroll(period);
    await logAction(s, "COMPUTE", "Payroll", period, `Tính bảng lương kỳ ${period}`);
    const ok = `Đã tính bảng lương kỳ ${fmtPeriod(period)}`;
    return fixedPeriod ? ok : { ok, next: { label: s.role === "ADMIN" ? "Xem lại và duyệt" : "Xem lại trước khi quản lý duyệt", href: `/payroll/${period}` } };
  });
  revalidatePath("/payroll");
  return res;
}

export async function approvePayrollAction(period: string, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.payrollApprove);
    await approvePayroll(period);
    await logAction(s, "APPROVE", "Payroll", period, `Duyệt bảng lương kỳ ${period}`);
    return "Đã duyệt bảng lương";
  });
  revalidatePath("/payroll");
  return res;
}
