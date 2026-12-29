import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { MEMBER_COOKIE, MEMBER_PATH, verifyMemberSession } from "@/lib/member-session";
import { canAccess } from "@/lib/permissions";

const MEMBER_PUBLIC = ["/hoi-vien/dang-nhap", "/hoi-vien/kich-hoat"];

// Chạy trước mọi request trang: chưa đăng nhập -> /login; sai vai trò -> /dashboard.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Cổng hội viên (BR-28): phiên riêng, không liên quan phiên nhân viên. Trang và action còn đối chiếu CSDL (getMember).
  if (pathname === MEMBER_PATH || pathname.startsWith(MEMBER_PATH + "/")) {
    if (MEMBER_PUBLIC.includes(pathname)) return NextResponse.next();
    const member = await verifyMemberSession(request.cookies.get(MEMBER_COOKIE)?.value);
    return member ? NextResponse.next() : NextResponse.redirect(new URL("/hoi-vien/dang-nhap", request.url));
  }

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  // Trang tư vấn và đăng ký hội viên trực tuyến (BR-36) là trang công khai, không cần đăng nhập
  if (pathname === "/dang-ky" || pathname === "/tu-van" || pathname.startsWith("/tu-van/")) return NextResponse.next();
  if (pathname === "/login") {
    return session ? NextResponse.redirect(new URL("/dashboard", request.url)) : NextResponse.next();
  }
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!canAccess(session.role, pathname)) {
    return NextResponse.redirect(new URL("/dashboard?denied=1", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Bỏ qua tài nguyên tĩnh và file trong /public
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
