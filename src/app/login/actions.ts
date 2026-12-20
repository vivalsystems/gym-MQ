"use server";

import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth";
import type { ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return { error: "Nhập tên đăng nhập và mật khẩu" };
  const ok = await login(username, password);
  if (!ok) {
    // Ghi nhật ký máy chủ để phát hiện dò mật khẩu (không ghi mật khẩu)
    console.warn(`[dang-nhap] sai: user=${JSON.stringify(username.slice(0, 50))} ip=${await clientIp()}`);
    return { error: "Sai tên đăng nhập hoặc mật khẩu, hoặc tài khoản đã bị khóa" };
  }
  redirect("/dashboard");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
