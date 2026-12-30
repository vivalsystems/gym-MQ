"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { formObject, oneOf, run, zDate, zId, zOptId, zOptText, zText, type ActionState } from "@/lib/action";
import { logAction } from "@/lib/audit-log";
import { requireRole } from "@/lib/auth";
import { CALL_RESULTS, CALL_RESULT_LABEL } from "@/lib/constants";
import { parseDateInput } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { prospectScope } from "@/lib/scope";
import { createProspect, recordCall, transferProspect, updateProspect } from "@/lib/services/prospect";

// Nhật ký chỉ ghi số thứ tự, không ghi tên và số điện thoại: khách không mua thì hai thông tin này phải xóa được hết (BR-41)

const info = z.object({ fullName: zText("họ tên", 2), phone: zText("số điện thoại"), packageId: zOptId, note: zOptText });
const createSchema = info.extend({ nextCallAt: zDate("ngày hẹn gọi lại") });

export async function createProspectAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = 0;
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.prospectWrite);
    const d = createSchema.parse(formObject(fd));
    // Sale luôn phụ trách khách mình thêm; ô người phụ trách chỉ có trên form của Lễ tân và Quản lý
    const ownerId = s.role === "SALES" ? s.employeeId : zOptId.parse(fd.get("ownerId"));
    const p = await createProspect({ ...d, nextCallAt: parseDateInput(d.nextCallAt), ownerId, consent: fd.get("consent") === "on" });
    id = p.id;
    await logAction(s, "CREATE", "Prospect", id, `Thêm khách tiềm năng #${id}, hẹn gọi ${fmtDate(p.nextCallAt!)}`);
  });
  if (res.error) return res;
  revalidatePath("/", "layout");
  redirect(`/khach-tiem-nang/${id}`);
}

export async function updateProspectAction(prospectId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.prospectWrite);
    const id = zId("khách").parse(prospectId);
    await updateProspect(id, prospectScope(s), info.parse(formObject(fd)));
    await logAction(s, "UPDATE", "Prospect", id, `Sửa thông tin khách tiềm năng #${id}`);
    return "Đã lưu thông tin khách";
  });
  if (!res.error) revalidatePath("/", "layout");
  return res;
}

export async function recordCallAction(prospectId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.prospectWrite);
    const id = zId("khách").parse(prospectId);
    const result = oneOf(fd.get("result"), CALL_RESULTS);
    const next = fd.get("nextCallAt");
    const p = await recordCall({
      id, result, nextCallAt: next ? parseDateInput(zDate("ngày hẹn gọi lại").parse(next)) : null, note: zOptText.parse(fd.get("note")), actorName: s.fullName,
    }, prospectScope(s));
    await logAction(s, result === "LOST" ? "REJECT" : "UPDATE", "Prospect", id, `Gọi khách tiềm năng #${id}: ${CALL_RESULT_LABEL[result]}${p.nextCallAt ? `, hẹn ${fmtDate(p.nextCallAt)}` : ""}${result === "LOST" ? ", đã xóa họ tên, số điện thoại và ghi chú" : ""}`);
    if (result === "AGREED") return "Đã ghi. Khách đã sang danh sách chờ lập gói của lễ tân.";
    if (result === "LOST") return "Đã đóng và xóa thông tin cá nhân của khách";
    return `Đã ghi, hẹn gọi lại ngày ${fmtDate(p.nextCallAt!)}`;
  });
  if (!res.error) revalidatePath("/", "layout");
  return res;
}

export async function transferProspectAction(prospectId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.prospectTransfer);
    const id = zId("khách").parse(prospectId);
    const owner = await transferProspect(id, zId("nhân viên phụ trách").parse(fd.get("ownerId")));
    await logAction(s, "UPDATE", "Prospect", id, `Chuyển khách tiềm năng #${id} cho ${owner.fullName} (${owner.code})`);
    return `Đã chuyển cho ${owner.fullName}`;
  });
  if (!res.error) revalidatePath("/", "layout");
  return res;
}
