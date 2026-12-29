"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { run, zId, type ActionState } from "@/lib/action";
import { ACTION_ROLES } from "@/lib/permissions";
import { proposalFromForm } from "@/lib/pt-form";
import { acceptRequest, addNote, closeRequest, counterRequest, type Actor } from "@/lib/services/pt-request";
import { planMessage } from "@/lib/services/pt-schedule";

/** Bốn thao tác của lễ tân trên một yêu cầu lịch tập (BR-34), cùng cách kiểm quyền, ghi nhật ký, làm mới trang. */
async function staff(id: number, what: string, fn: (id: number, actor: Actor) => Promise<string>): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.ptSchedule);
    const rid = zId("yêu cầu").parse(id);
    const msg = await fn(rid, { side: "STAFF", name: s.fullName });
    await logAction(s, "NEGOTIATE", "PtScheduleRequest", rid, `${what} yêu cầu lịch tập #${rid}. ${msg}`);
    return msg;
  });
  revalidatePath("/yeu-cau-lich", "layout");
  revalidatePath("/pt");
  return res;
}
const text = (fd: FormData) => String(fd.get("note") ?? "");

export async function acceptAction(id: number, version: number, _: ActionState, fd: FormData) {
  return staff(id, "Đồng ý", async (rid, a) => planMessage(await acceptRequest(rid, a, Number(version), text(fd))));
}
export async function counterAction(id: number, version: number, _: ActionState, fd: FormData) {
  return staff(id, "Đề nghị giờ khác cho", async (rid, a) => {
    await counterRequest(rid, a, Number(version), proposalFromForm(fd), text(fd));
    return "Đã gửi đề nghị, chờ hội viên trả lời";
  });
}
export async function rejectAction(id: number, _: ActionState, fd: FormData) {
  return staff(id, "Từ chối", async (rid, a) => { await closeRequest(rid, a, text(fd)); return "Đã từ chối"; });
}
export async function noteAction(id: number, _: ActionState, fd: FormData) {
  return staff(id, "Ghi chú", async (rid, a) => { await addNote(rid, a, text(fd)); return "Đã gửi ghi chú"; });
}
