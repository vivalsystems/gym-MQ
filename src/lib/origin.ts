import "server-only";
import { headers } from "next/headers";

/** Địa chỉ gốc đúng như người dùng đang mở (tên miền hoặc IP nội bộ), để ghép liên kết gửi cho khách. */
export async function siteOrigin() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() || "http";
  return `${proto}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost"}`;
}
