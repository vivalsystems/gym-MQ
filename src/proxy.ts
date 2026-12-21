import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { canAccess } from "@/lib/permissions";

// Chạy trước mọi request trang: chưa đăng nhập -> /login; sai vai trò -> /dashboard.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  // Trang tư vấn khách hàng công khai, không cần đăng nhập
  if (pathname === "/tu-van" || pathname.startsWith("/tu-van/")) return NextResponse.next();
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
