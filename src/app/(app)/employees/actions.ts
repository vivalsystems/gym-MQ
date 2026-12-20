"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { ROLES } from "@/lib/constants";
import { formObject, run, zDate, zMoney, zOptText, zText, type ActionState } from "@/lib/action";
import { parseDateInput } from "@/lib/dates";
import { nextCode } from "@/lib/services/codes";
import { assertBiz } from "@/lib/services/errors";

const schema = z.object({
  fullName: zText("họ tên", 2),
  gender: zOptText,
  phone: zOptText,
  email: zOptText,
  position: z.enum(["MANAGER", "RECEPTIONIST", "TRAINER", "SALES", "ACCOUNTANT"]),
  baseSalary: zMoney("Lương cơ bản"),
  allowance: zMoney("Phụ cấp"),
  startDate: zDate("ngày vào làm"),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export async function saveEmployee(id: number | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.employeeWrite);
    const d = schema.parse(formObject(fd));
    const data = { ...d, startDate: parseDateInput(d.startDate) };
    if (id) await db.employee.update({ where: { id }, data });
    else await db.$transaction(async (tx) => tx.employee.create({ data: { ...data, code: await nextCode(tx, "employee") } }));
    await logAction(s, id ? "UPDATE" : "CREATE", "Employee", id, `${id ? "Sửa" : "Thêm"} nhân viên ${d.fullName}`);
    return id ? "Đã cập nhật nhân viên" : "Đã thêm nhân viên";
  });
  revalidatePath("/employees");
  return res;
}

export async function saveAccount(employeeId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.employeeWrite);
    const role = z.enum(ROLES).parse(fd.get("role"));
    const password = String(fd.get("password") ?? "");
    const existing = await db.user.findUnique({ where: { employeeId } });
    if (existing) {
      await db.user.update({
        where: { id: existing.id },
        data: {
          role,
          isActive: fd.get("isActive") !== "off",
          ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
        },
      });
      await logAction(s, "UPDATE", "User", existing.username, `Sửa tài khoản ${existing.username} (vai trò ${role}${password ? ", đặt lại mật khẩu" : ""})`);
      return "Đã cập nhật tài khoản";
    }
    const username = String(fd.get("username") ?? "").trim();
    assertBiz(/^[a-z0-9._]{3,30}$/.test(username), "Tên đăng nhập 3-30 ký tự a-z, 0-9, dấu chấm, gạch dưới");
    assertBiz(password.length >= 6, "Mật khẩu tối thiểu 6 ký tự");
    await db.user.create({ data: { username, role, employeeId, passwordHash: await bcrypt.hash(password, 10) } });
    await logAction(s, "CREATE", "User", username, `Tạo tài khoản ${username} (vai trò ${role})`);
    return "Đã tạo tài khoản";
  });
  revalidatePath("/employees");
  return res;
}
