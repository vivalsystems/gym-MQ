"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zMoney, zOptText, zText, type ActionState } from "@/lib/action";
import { nextCode } from "@/lib/services/codes";
import { assertBiz } from "@/lib/services/errors";

const schema = z.object({
  name: zText("tên gói"),
  type: z.enum(["MEMBERSHIP", "PT"], { message: "Chọn loại gói" }),
  durationDays: z.coerce.number().int().positive("Thời hạn phải lớn hơn 0"),
  sessions: z.preprocess((v) => (v === "" ? null : Number(v)), z.number().int().positive().nullable()),
  price: zMoney("Giá"),
  description: zOptText,
});

export async function savePackage(id: number | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.packageWrite);
    const d = schema.parse(formObject(fd));
    if (d.type === "PT") assertBiz(d.sessions, "Gói PT phải có số buổi");
    const data = { ...d, sessions: d.type === "PT" ? d.sessions : null, isActive: fd.get("isActive") !== "off" };
    if (id) await db.package.update({ where: { id }, data });
    else await db.$transaction(async (tx) => tx.package.create({ data: { ...data, code: await nextCode(tx, "package") } }));
    await logAction(s, id ? "UPDATE" : "CREATE", "Package", id, `${id ? "Sửa" : "Thêm"} gói tập ${d.name} (${d.price} đ)`);
    return id ? "Đã cập nhật gói" : "Đã thêm gói";
  });
  revalidatePath("/packages");
  return res;
}
