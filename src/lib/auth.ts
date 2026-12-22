import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { Role } from "./constants";
import { SESSION_COOKIE, SESSION_HOURS, signSession, verifySession, type SessionPayload } from "./session";

export async function getSession() {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** Dùng trong trang: chưa đăng nhập thì chuyển về /login. */
export async function requireSession() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** Dùng trong trang chỉ dành cho một số vai trò (form ghi): không đủ quyền thì trả 404, không lộ dữ liệu trong form. */
export async function requirePageRole(roles: readonly Role[]) {
  const s = await requireSession();
  if (!roles.includes(s.role)) notFound();
  return s;
}

/** Dùng trong Server Action: kiểm tra vai trò, ném lỗi nếu không đủ quyền. */
export async function requireRole(roles: readonly Role[]): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) throw new Error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
  if (!roles.includes(s.role)) throw new Error("Bạn không có quyền thực hiện thao tác này");
  return s;
}

/**
 * Cờ Secure: mặc định bật ở bản production. COOKIE_SECURE=false khi người dùng vào thẳng bằng http qua VPN
 * (trình duyệt không lưu cookie Secure trên http, trừ localhost); khi có tên miền HTTPS thì để true.
 */
export function cookieSecure() {
  return process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production";
}

export async function login(username: string, password: string) {
  const user = await db.user.findUnique({ where: { username }, include: { employee: true } });
  if (!user || !user.isActive) return false;
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return false;
  const token = await signSession({
    userId: user.id,
    username: user.username,
    role: user.role as Role,
    employeeId: user.employeeId,
    fullName: user.employee?.fullName ?? user.username,
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return true;
}

export async function logout() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
