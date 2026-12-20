// Quy tắc tin X-Forwarded-For cho server.mjs (tách riêng để kiểm thử: node --test tests/trusted-proxy.test.mjs).
const LOCAL = new Set(["127.0.0.1", "::1"]);

/** Bỏ tiền tố IPv4-mapped (::ffff:192.168.1.10 -> 192.168.1.10). */
export const normIp = (ip) => String(ip ?? "").trim().replace(/^::ffff:/i, "");

/**
 * IP người dùng. Kết nối đến từ proxy tin cậy (hoặc chính máy này) và có X-Forwarded-For: lấy phần tử CUỐI,
 * là phần tử do chính proxy thêm vào; các phần tử trước do phía người dùng gửi, không tin.
 * Kết nối từ nơi khác: dùng IP của kết nối, bỏ qua X-Forwarded-For.
 */
export function resolveClientIp(remote, xff, trusted) {
  const r = normIp(remote);
  if ((trusted.has(r) || LOCAL.has(r)) && xff) {
    const parts = String(xff).split(",").map(normIp).filter(Boolean);
    if (parts.length) return { ip: parts[parts.length - 1], trusted: true };
  }
  return { ip: r, trusted: false };
}
