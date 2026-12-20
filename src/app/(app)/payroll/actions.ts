"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { run, type ActionState } from "@/lib/action";
import { approvePayroll, computePayroll } from "@/lib/services/payroll";

export async function computePayrollAction(fixedPeriod: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const period = fixedPeriod ?? String(fd.get("period") ?? "");
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.payrollCompute);
    await computePayroll(period);
    return `Đã tính bảng lương kỳ ${period}`;
  });
  revalidatePath("/payroll");
  return res;
}

export async function approvePayrollAction(period: string, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.payrollApprove);
    await approvePayroll(period);
    return "Đã duyệt bảng lương";
  });
  revalidatePath("/payroll");
  return res;
}
