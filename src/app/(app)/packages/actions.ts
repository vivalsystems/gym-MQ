"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zIds, zMoney, zOptText, zText, type ActionState } from "@/lib/action";
import { ALL_CLASSES, NO_CLASS, encodeClassIds } from "@/lib/package-access";
import { nextCode } from "@/lib/services/codes";
import { assertBiz } from "@/lib/services/errors";

const schema = z.object({
  name: zText("tên gói"),
  type: z.enum(["MEMBERSHIP", "PT"], { message: "Chọn loại gói" }),
  durationDays: z.coerce.number({ message: "Thời hạn phải là số ngày" }).int("Thời hạn phải là số nguyên").positive("Thời hạn phải lớn hơn 0"),
  sessions: z.preprocess((v) => (v === "" ? null : Number(v)), z.number({ message: "Số buổi phải là số" }).int("Số buổi phải là số nguyên").positive("Số buổi phải lớn hơn 0").nullable()),
  price: zMoney("Giá"),
  description: zOptText,
  classMode: z.enum([ALL_CLASSES, NO_CLASS, "SOME"], { message: "Chọn lớp nhóm được học" }),
});

export async function savePackage(id: number | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.packageWrite);
    const { classMode, ...d } = schema.parse(formObject(fd));
    if (d.type === "PT") assertBiz(d.sessions, "Gói PT phải có số buổi");
    const gymAccess = fd.get("gymAccess") !== "off";
    let classAccess: string = classMode;
    if (classMode === "SOME") {
      const ids = zIds("lớp nhóm").parse(fd.getAll("classTypeIds"));
      assertBiz((await db.classType.count({ where: { id: { in: ids } } })) === new Set(ids).size, "Loại lớp không tồn tại");
      classAccess = encodeClassIds(ids);
    }
    assertBiz(gymAccess || d.type === "PT" || classAccess !== NO_CLASS, "Gói phải gồm tập tự do hoặc ít nhất một lớp nhóm");
    const data = { ...d, sessions: d.type === "PT" ? d.sessions : null, isActive: fd.get("isActive") !== "off", gymAccess, classAccess };
    if (id) await db.package.update({ where: { id }, data });
    else await db.$transaction(async (tx) => tx.package.create({ data: { ...data, code: await nextCode(tx, "package") } }));
    await logAction(s, id ? "UPDATE" : "CREATE", "Package", id, `${id ? "Sửa" : "Thêm"} gói tập ${d.name} (${d.price} đ)`);
    return id ? "Đã cập nhật gói" : "Đã thêm gói";
  });
  revalidatePath("/packages");
  return res;
}
