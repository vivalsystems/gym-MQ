"use server";

import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth";
import type { ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { audit } from "@/lib/services/audit";
import { db } from "@/lib/db";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return { error: "Nhập tên đăng nhập và mật khẩu" };
  const ok = await login(username, password);
  if (!ok) {
    // Ghi nhật ký máy chủ để phát hiện dò mật khẩu (không ghi mật khẩu)
    const ip = await clientIp();
    console.warn(`[dang-nhap] sai: user=${JSON.stringify(username.slice(0, 50))} ip=${ip}`);
    await audit(null, "LOGIN_FAIL", "User", null, `Đăng nhập thất bại: ${username.slice(0, 50)}`, undefined, ip);
    return { error: "Sai tên đăng nhập hoặc mật khẩu, hoặc tài khoản đã bị khóa" };
  }
  const u = await db.user.findUnique({ where: { username } });
  if (u) await audit({ userId: u.id, username: u.username, role: u.role }, "LOGIN", "User", u.username, "Đăng nhập thành công", undefined, await clientIp());
  redirect("/dashboard");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
