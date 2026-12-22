import { createHmac, timingSafeEqual } from "node:crypto";
import { assertBiz } from "./errors";

/**
 * BR-31: mã QR check-in có thời hạn (docs/adr/ADR-011-cong-hoi-vien-va-qr.md).
 *
 * Mã gồm đúng 40 chữ số: [2] phiên bản "10" + [8] id hội viên + [10] thời điểm hết hạn (giây Unix) + [20] chữ ký HMAC-SHA256 rút gọn.
 * Vì sao chỉ dùng chữ số: máy quét USB ở quầy "gõ" nội dung mã như bàn phím; nếu có chữ cái, bộ gõ tiếng Việt (Telex)
 * trên máy lễ tân sẽ biến đổi chuỗi ("AA" -> "Â") và chữ ký sai. Mã toàn số cũng cho hình QR thưa, camera dễ đọc.
 * Vì sao có hạn: ảnh chụp thẻ gửi cho người khác hết dùng được sau QR_TTL_SECONDS giây.
 */
const VERSION = "10";
const MAC_MOD = BigInt("1" + "0".repeat(20));
export const QR_PATTERN = /^\d{40}$/;

function mac(body: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Thiếu AUTH_SECRET (tối thiểu 32 ký tự) trong file .env");
  // Khóa dẫn xuất riêng cho QR: chữ ký QR không dùng lẫn được với JWT phiên đăng nhập
  const key = createHmac("sha256", secret).update("gymapp:qr-checkin:v1").digest();
  const n = BigInt("0x" + createHmac("sha256", key).update(body).digest("hex"));
  return (n % MAC_MOD).toString().padStart(20, "0");
}

export function signQr(memberId: number, ttlSeconds: number, now: Date = new Date()) {
  assertBiz(Number.isInteger(memberId) && memberId > 0 && memberId < 1e8, "Mã hội viên không hợp lệ");
  const exp = Math.floor(now.getTime() / 1000) + ttlSeconds;
  const body = VERSION + String(memberId).padStart(8, "0") + String(exp).padStart(10, "0");
  return body + mac(body);
}

/** Trả id hội viên nếu mã đúng chữ ký và còn hạn; ngược lại ném lỗi nghiệp vụ. */
export function verifyQr(token: string, now: Date = new Date()) {
  assertBiz(QR_PATTERN.test(token) && token.startsWith(VERSION), "Mã QR không hợp lệ");
  const body = token.slice(0, 20);
  assertBiz(timingSafeEqual(Buffer.from(mac(body)), Buffer.from(token.slice(20))), "Mã QR không hợp lệ");
  assertBiz(Number(body.slice(10)) * 1000 > now.getTime(), "Mã QR đã hết hạn. Đề nghị hội viên mở lại thẻ để lấy mã mới.");
  return Number(body.slice(2, 10));
}
