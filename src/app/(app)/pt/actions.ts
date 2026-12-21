"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { oneOf, run, type ActionState } from "@/lib/action";
import { completePtSession, setPtStatus } from "@/lib/services/schedule";
import { assertBiz } from "@/lib/services/errors";

export async function ptStatusAction(id: number, status: "DONE" | "CANCELLED" | "NO_SHOW", _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.ptConfirm);
    status = oneOf(status, ["DONE", "CANCELLED", "NO_SHOW"] as const);
    if (s.role === "TRAINER") {
      const pt = await db.ptSession.findUnique({ where: { id } });
      assertBiz(pt?.trainerId === s.employeeId, "Bạn chỉ xác nhận buổi PT của mình");
    }
    if (status === "DONE") await completePtSession(id);
    else await setPtStatus(id, status);
    await logAction(s, "STATUS", "PtSession", id, `Buổi PT #${id}: ${status}`);
    return "Đã cập nhật";
  });
  revalidatePath("/pt");
  return res;
}
