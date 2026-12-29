"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { SETTING_KEYS } from "@/lib/settings";
import { formObject, run, zDate, zText, type ActionState } from "@/lib/action";
import { parseDateInput } from "@/lib/dates";
import { assertBiz } from "@/lib/services/errors";

const schema = z.object({ key: z.enum(SETTING_KEYS), value: zText("giá trị"), effectiveFrom: zDate("ngày hiệu lực") });

/** Thêm giá trị mới cho tham số kèm ngày hiệu lực (không sửa giá trị cũ). */
export async function addSettingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.settingWrite);
    const d = schema.parse(formObject(fd));
    if (d.key === "WORK_START_TIME") assertBiz(/^\d{2}:\d{2}$/.test(d.value), "Giờ có dạng HH:MM");
    else if (!d.key.startsWith("GYM_")) assertBiz(!Number.isNaN(Number(d.value)), "Giá trị phải là số (tỷ lệ dùng dấu chấm, ví dụ 0.05)");
    if (d.key === "PT_NO_SHOW_CHARGE") assertBiz(["0", "1"].includes(d.value), "Chỉ nhận 1 (có trừ buổi) hoặc 0 (không trừ)");
    if (d.key === "PT_NO_SHOW_COMMISSION_SHARE") assertBiz(Number(d.value) >= 0 && Number(d.value) <= 1, "Nhập từ 0 đến 1, ví dụ 0.5 là một nửa hoa hồng");
    if (d.key === "PT_ABSENCE_NOTICE_HOURS") assertBiz(Number(d.value) >= 0, "Số giờ không được âm");
    const prev = await db.setting.findFirst({ where: { key: d.key }, orderBy: { effectiveFrom: "desc" } });
    await db.setting.create({
      data: { key: d.key, value: d.value, unit: prev?.unit, description: prev?.description ?? d.key, effectiveFrom: parseDateInput(d.effectiveFrom) },
    });
    await logAction(s, "UPDATE", "Setting", d.key, `Tham số ${d.key} = ${d.value} từ ${d.effectiveFrom}`, { previous: prev?.value ?? null });
    return "Đã thêm giá trị tham số";
  });
  revalidatePath("/settings");
  return res;
}
