import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieSecure } from "./auth";
import { db } from "./db";
import { MEMBER_COOKIE, MEMBER_PATH, MEMBER_SESSION_DAYS, signMemberSession, verifyMemberSession } from "./member-session";

/**
 * Hội viên đang đăng nhập cổng, hoặc null. Khác phiên nhân viên, mỗi yêu cầu đều đối chiếu CSDL:
 * tài khoản bị khóa, cấp lại mã hoặc hội viên ngừng hoạt động thì phiên hết hiệu lực ngay (BR-28).
 * memberId LUÔN lấy từ đây, không nhận từ form hay URL.
 */
export async function getMember() {
  const s = await verifyMemberSession((await cookies()).get(MEMBER_COOKIE)?.value);
  if (!s) return null;
  const acc = await db.memberAccount.findUnique({ where: { memberId: s.memberId }, include: { member: true } });
  if (!acc?.isActive || acc.sessionVersion !== s.v || acc.member.status !== "ACTIVE") return null;
  return acc.member;
}

/** Dùng trong trang của cổng. */
export async function requireMemberPage() {
  return (await getMember()) ?? redirect("/hoi-vien/dang-nhap");
}

/** Dùng trong Server Action của cổng. */
export async function requireMember() {
  const m = await getMember();
  if (!m) throw new Error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
  return m;
}

export async function startMemberSession(acc: { memberId: number; sessionVersion: number }) {
  (await cookies()).set(MEMBER_COOKIE, await signMemberSession({ memberId: acc.memberId, v: acc.sessionVersion }), {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: MEMBER_PATH, // trình duyệt không gửi cookie này tới trang nhân viên
    maxAge: MEMBER_SESSION_DAYS * 24 * 3600,
  });
}

export async function endMemberSession() {
  (await cookies()).delete({ name: MEMBER_COOKIE, path: MEMBER_PATH });
}
