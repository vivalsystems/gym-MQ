"use server";

import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth";
import type { ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { audit } from "@/lib/services/audit";
import { db } from "@/lib/db";
import { loginBlocked } from "@/lib/services/login-guard";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return { error: "Nhập tên đăng nhập và mật khẩu" };
  const ip = await clientIp();
  // BR-26: kiểm tra trước khi so mật khẩu, để khi đang bị khóa thì đoán đúng cũng không vào được
  const guard = await loginBlocked(username, ip);
  if (guard.blocked) {
    await audit(null, "LOGIN_BLOCKED", "User", username.slice(0, 50), `Chặn đăng nhập do sai nhiều lần: ${username.slice(0, 50)}`, undefined, ip);
    return { error: `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${guard.minutes} phút hoặc liên hệ quản lý.` };
  }
  const ok = await login(username, password);
  if (!ok) {
    // Ghi nhật ký máy chủ để phát hiện dò mật khẩu (không ghi mật khẩu)
    console.warn(`[dang-nhap] sai: user=${JSON.stringify(username.slice(0, 50))} ip=${ip}`);
    await audit(null, "LOGIN_FAIL", "User", username.slice(0, 50), `Đăng nhập thất bại: ${username.slice(0, 50)}`, undefined, ip);
    return { error: "Sai tên đăng nhập hoặc mật khẩu, hoặc tài khoản đã bị khóa" };
  }
  const u = await db.user.findUnique({ where: { username } });
  if (u) await audit({ userId: u.id, username: u.username, role: u.role }, "LOGIN", "User", u.username, "Đăng nhập thành công", undefined, ip);
  redirect("/dashboard");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
