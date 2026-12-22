import { SignJWT, jwtVerify } from "jose";
import { secretKey } from "./session";

// Phiên của hội viên trên cổng /hoi-vien (BR-28). Dùng chung cho proxy.ts và server, không import Prisma.
// Khác phiên nhân viên ở cả cookie lẫn audience của JWT: token hội viên chép sang cookie nhân viên cũng bị từ chối.
export const MEMBER_COOKIE = "gym_member";
export const MEMBER_PATH = "/hoi-vien";
export const MEMBER_SESSION_DAYS = 7;
const AUDIENCE = "gym-member";

/** v = sessionVersion của tài khoản lúc đăng nhập. */
export type MemberSessionPayload = { memberId: number; v: number };

export async function signMemberSession(p: MemberSessionPayload) {
  return new SignJWT(p)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MEMBER_SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifyMemberSession(token: string | undefined): Promise<MemberSessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"], audience: AUDIENCE });
    return payload as unknown as MemberSessionPayload;
  } catch {
    return null;
  }
}
