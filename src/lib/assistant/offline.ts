/**
 * Chế độ offline: nhận diện ý định bằng từ khóa (không cần mạng, không cần API key).
 * Chuẩn hóa câu hỏi (bỏ dấu, chữ thường), tách thực thể (mã HV, số điện thoại, ngày),
 * rồi gọi đúng hàm tra cứu trong tools.ts.
 */
import { addDays, today, vnDate, vnParts } from "../dates";
import * as T from "./tools";

export function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "hôm nay", "ngày mai", "hôm qua", "thứ 5", "25/12" -> ngày (giờ VN). */
export function parseDay(q: string): Date {
  const t = today();
  if (/ngay mai/.test(q)) return addDays(t, 1);
  if (/hom qua/.test(q)) return addDays(t, -1);
  const dm = q.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/);
  if (dm) return vnDate(dm[3] ? Number(dm[3]) : vnParts(t).year, Number(dm[2]), Number(dm[1]));
  const wd = q.match(/thu (2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)|chu nhat/);
  if (wd) {
    const map: Record<string, number> = { "2": 1, hai: 1, "3": 2, ba: 2, "4": 3, tu: 3, "5": 4, nam: 4, "6": 5, sau: 5, "7": 6, bay: 6 };
    const target = wd[0] === "chu nhat" ? 0 : map[wd[1]];
    const cur = vnParts(t).weekday;
    return addDays(t, (target - cur + 7) % 7);
  }
  return t;
}

const CODE_RE = /\bHV\d{3,}\b/i;
const PHONE_RE = /(?:\+?84|0)(?:[\s.-]?\d){9}\b/;

/** Câu hỏi có mang mã hội viên hoặc số điện thoại không (dữ liệu cá nhân, chỉ xử lý cục bộ). */
export function hasPersonalData(raw: string) {
  return CODE_RE.test(raw) || PHONE_RE.test(raw);
}

/** Tách mã hội viên và số điện thoại (đưa +84 về 0). */
export function extractCredentials(raw: string): { code: string | null; phone: string | null } {
  const code = raw.match(CODE_RE)?.[0].toUpperCase() ?? null;
  const p = raw.match(PHONE_RE)?.[0].replace(/\D/g, "") ?? null;
  return { code, phone: p ? p.replace(/^84/, "0") : null };
}

/** Ý định "tra cứu gói của tôi" khi khách chưa đưa mã/số điện thoại. */
export function isMemberIntent(q: string) {
  return /(goi cua (toi|em|minh)|con bao nhieu buoi|con may buoi|bao gio het han|khi nao het han|het han (chua|ngay nao|khi nao)|tra cuu goi|kiem tra goi|con no|con thieu)/.test(q);
}

export const SUGGESTIONS = [
  "Bảng giá gói tập",
  "Lịch lớp ngày mai",
  "Giờ mở cửa",
  "Đăng ký thế nào?",
  "Tra cứu gói của tôi",
];

const ASK_CREDENTIALS =
  "Để tra cứu gói của anh/chị, vui lòng nhập mã hội viên và số điện thoại đã đăng ký trong cùng một tin nhắn, ví dụ: \"HV0001 0912345678\". " +
  "Thông tin này chỉ được tra cứu trên máy chủ của phòng tập, không gửi cho bên thứ ba.";

export async function answerOffline(raw: string): Promise<string> {
  const q = normalize(raw);
  if (!q) return "Anh/chị muốn hỏi gì ạ?";

  // Hội viên tra cứu gói của mình: cần cả mã HV và số điện thoại
  if (hasPersonalData(raw)) {
    const { code, phone } = extractCredentials(raw);
    if (code && phone) return (await T.memberStatus(code, phone)).text;
    return ASK_CREDENTIALS;
  }
  if (isMemberIntent(q)) return ASK_CREDENTIALS;

  if (/^(xin )?chao|^hello|^hi\b|^alo/.test(q)) {
    return `Xin chào! Tôi là trợ lý tư vấn của phòng tập. Anh/chị có thể hỏi, ví dụ:\n• ${SUGGESTIONS.join("\n• ")}`;
  }
  if (/dang ky|lam the nao de tap|thu tuc|lam hoi vien|tro thanh hoi vien|can mang gi/.test(q)) return (await T.howToRegister()).text;
  if (/lich lop|lich tap|lop (gi|nao)|yoga|zumba|spinning|boxing|body pump|lop nhom/.test(q)) return (await T.classSchedule(parseDay(q))).text;
  if (/goi tap|bang gia|gia goi|goi nao|bao nhieu tien|gia (bao nhieu|the nao)|hoc phi|\bpt\b|ca nhan/.test(q)) return (await T.packageList()).text;
  if (/gio (mo|dong)|mo cua|dong cua|may gio|dia chi|o dau|hotline|so dien thoai|lien he/.test(q)) return (await T.gymInfo()).text;

  return `Xin lỗi, tôi chưa hiểu câu hỏi. Tôi trả lời được các câu như:\n• ${SUGGESTIONS.join("\n• ")}`;
}
