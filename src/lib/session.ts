import { SignJWT, jwtVerify } from "jose";
import type { Role } from "./constants";

// Phần JWT dùng chung cho proxy.ts và server (không import Prisma để chạy được ở proxy).
export const SESSION_COOKIE = "gym_session";
export const SESSION_HOURS = 8;
/** Phân biệt với phiên hội viên (member-session.ts): cùng khóa ký nhưng khác audience nên không dùng lẫn được (BR-28). */
const AUDIENCE = "gym-staff";

export type SessionPayload = {
  userId: number;
  username: string;
  role: Role;
  employeeId: number | null;
  fullName: string;
};

export function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Thiếu AUTH_SECRET (tối thiểu 32 ký tự) trong file .env");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"], audience: AUDIENCE });
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}
