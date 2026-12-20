// Máy chủ production của GymApp khi chạy sau reverse proxy (docs/trien-khai/may-chu-win10.md).
// Chạy: node server.mjs (sau npm run build). Biến môi trường (đọc từ .env của thư mục chạy):
//   PORT                  cổng nghe, mặc định 3000
//   HOST                  địa chỉ nghe, mặc định 0.0.0.0
//   TRUSTED_PROXY_IPS     danh sách IP reverse proxy được tin, cách nhau dấu phẩy (ví dụ IP LAN của NAS)
//
// Quy tắc tin X-Forwarded-*: chỉ khi kết nối TCP đến từ một IP trong TRUSTED_PROXY_IPS (hoặc từ chính máy này).
// Yêu cầu từ nơi khác: xóa mọi header X-Forwarded-* / X-Client-Ip do phía gửi tự đặt, rồi để Next.js tự điền theo
// kết nối thật. App chỉ đọc IP người dùng qua header X-Client-Ip do máy chủ này đặt (src/lib/client-ip.ts).
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { resolveClientIp } from "./trusted-proxy.mjs";

if (existsSync(".env")) process.loadEnvFile(".env");
// Bản production: cookie phiên có cờ Secure (src/lib/auth.ts). Đặt trước khi nạp Next.
process.env.NODE_ENV = "production";
const { default: next } = await import("next");

const port = Number(process.env.PORT) || 3000;
const hostname = process.env.HOST || "0.0.0.0";
const trusted = new Set(
  (process.env.TRUSTED_PROXY_IPS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();
createServer((req, res) => {
  const { ip, trusted: ok } = resolveClientIp(req.socket.remoteAddress, req.headers["x-forwarded-for"], trusted);
  if (!ok) {
    for (const h of Object.keys(req.headers)) {
      if (h.startsWith("x-forwarded-") || h === "x-real-ip" || h === "forwarded") delete req.headers[h];
    }
  }
  req.headers["x-client-ip"] = ip;
  handle(req, res);
}).listen(port, hostname, () => {
  console.log(
    `GymApp production: http://${hostname}:${port} (proxy tin cậy: ${[...trusted].join(", ") || "không có"})`,
  );
});
