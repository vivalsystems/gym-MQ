"use server";

import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth";
import type { ActionState } from "@/lib/action";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return { error: "Nhập tên đăng nhập và mật khẩu" };
  const ok = await login(username, password);
  if (!ok) return { error: "Sai tên đăng nhập hoặc mật khẩu, hoặc tài khoản đã bị khóa" };
  redirect("/dashboard");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
