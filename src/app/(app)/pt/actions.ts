"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { oneOf, run, type ActionState } from "@/lib/action";
import { cancelPtSession, completePtSession, markPtNoShow } from "@/lib/services/schedule";
import { fmtDateTime } from "@/lib/format";
import { assertBiz } from "@/lib/services/errors";

export async function ptStatusAction(id: number, status: "DONE" | "CANCELLED" | "NO_SHOW" | "NOTICE", _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.ptConfirm);
    status = oneOf(status, ["DONE", "CANCELLED", "NO_SHOW", "NOTICE"] as const);
    const pt = await db.ptSession.findUnique({ where: { id: Number(id) || -1 } });
    assertBiz(pt, "Không tìm thấy buổi PT");
    if (s.role === "TRAINER") assertBiz(pt.trainerId === s.employeeId, "Bạn chỉ xác nhận buổi PT của mình");
    // BR-11: xác nhận trước giờ tập là trừ buổi và trả hoa hồng cho buổi chưa diễn ra
    if (status === "DONE") assertBiz(pt.startAt <= new Date(), "Chưa đến giờ tập, chưa thể ghi hoàn thành");
    let msg = "Đã ghi hoàn thành, trừ 1 buổi của gói";
    if (status === "DONE") await completePtSession(id);
    else {
      // NOTICE: hội viên báo nghỉ trước hạn; CANCELLED: phòng gym hủy; NO_SHOW: vắng không báo (BR-35)
      const r = status === "NO_SHOW" ? await markPtNoShow(id) : await cancelPtSession(id, status === "NOTICE" ? "MEMBER" : "GYM");
      msg = "charged" in r && r.charged ? "Đã ghi vắng, trừ 1 buổi" : status === "NO_SHOW" ? "Đã ghi vắng" : "Đã hủy, không trừ buổi";
      if (r.makeupAt) msg += `. Buổi bù: ${fmtDateTime(r.makeupAt)}`;
    }
    await logAction(s, "STATUS", "PtSession", id, `Buổi PT #${id}: ${status}. ${msg}`);
    return msg;
  });
  revalidatePath("/pt");
  return res;
}
