import "server-only";
import { headers } from "next/headers";

/**
 * IP người dùng của request hiện tại. Chỉ đúng khi app chạy bằng server.mjs: server.mjs xóa header
 * X-Client-Ip do phía gửi tự đặt và chỉ lấy X-Forwarded-For khi kết nối đến từ proxy tin cậy (TRUSTED_PROXY_IPS).
 * Chạy `next dev`/`next start` trực tiếp thì trả "không rõ".
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-client-ip") ?? "không rõ";
}
