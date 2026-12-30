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
import { fmtDate } from "@/lib/format";
import { parseSetting, settingLabel, showSetting } from "@/lib/setting-form";
import { assertBiz } from "@/lib/services/errors";

const schema = z.object({ key: z.enum(SETTING_KEYS), value: zText("giá trị"), effectiveFrom: zDate("ngày hiệu lực") });

/** Thêm giá trị mới cho tham số kèm ngày hiệu lực (không sửa giá trị cũ). */
export async function addSettingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.settingWrite);
    const d = schema.parse(formObject(fd));
    const value = parseSetting(d.key, d.value);
    const from = parseDateInput(d.effectiveFrom);
    const prev = await db.setting.findFirst({ where: { key: d.key }, orderBy: { effectiveFrom: "desc" } });
    const clash = await db.setting.findUnique({ where: { key_effectiveFrom: { key: d.key, effectiveFrom: from } } });
    assertBiz(!clash, `Tham số này đã có giá trị bắt đầu từ ${fmtDate(from)}. Giá trị đã lưu không sửa được, hãy chọn ngày khác`);
    await db.setting.create({
      data: { key: d.key, value, unit: prev?.unit, description: prev?.description ?? d.key, effectiveFrom: from },
    });
    await logAction(s, "UPDATE", "Setting", d.key, `Tham số ${d.key} = ${value} từ ${d.effectiveFrom}`, { previous: prev?.value ?? null });
    return `Đã lưu ${settingLabel(prev?.description ?? d.key)}: ${showSetting(d.key, value, prev?.unit)}, áp dụng từ ${fmtDate(from)}`;
  });
  revalidatePath("/settings");
  return res;
}
