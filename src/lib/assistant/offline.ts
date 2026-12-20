/**
 * Chế độ offline: nhận diện ý định bằng từ khóa (không cần mạng, không cần API key).
 * Chuẩn hóa câu hỏi (bỏ dấu, chữ thường), tách thực thể (mã HV, số điện thoại, ngày, tháng),
 * rồi gọi đúng hàm tra cứu trong tools.ts.
 */
import { addDays, periodOf, today, vnDate, vnParts } from "../dates";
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

/** "tháng 11", "thang 11/2026", "tháng trước", "tháng này" -> YYYY-MM. */
export function parsePeriod(q: string): string {
  const cur = periodOf(today());
  if (/thang truoc/.test(q)) {
    const [y, m] = cur.split("-").map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  }
  const m = q.match(/thang (\d{1,2})(?:[\/ ](?:nam )?(\d{4}))?/);
  if (m) return `${m[2] ?? cur.slice(0, 4)}-${String(Number(m[1])).padStart(2, "0")}`;
  return cur;
}

function extractMemberKeyword(raw: string, q: string): string | null {
  const code = raw.match(/\bHV\d{3,}\b/i);
  if (code) return code[0].toUpperCase();
  const phone = raw.match(/\b0\d{9}\b/);
  if (phone) return phone[0];
  // "hội viên Nguyễn Văn A", "tra cứu Lan": lấy phần sau từ khóa trong câu gốc (giữ dấu)
  const m = raw.match(/(?:hội viên|hoi vien|khách|khach|tra cứu|tra cuu|tìm|tim)\s+(.+?)[?.!]*$/i);
  if (m && !/^(nao|nào|sap|sắp|con|còn)/i.test(m[1])) return m[1].trim();
  return q ? null : null;
}

export const SUGGESTIONS = [
  "Hôm nay thế nào?",
  "Lịch lớp ngày mai",
  "Tra cứu HV0005",
  "Gói nào sắp hết hạn?",
  "Doanh thu tháng này",
  "Hoa hồng của tôi tháng này",
  "Cách bảo lưu gói",
];

export async function answerOffline(asker: T.Asker, raw: string): Promise<string> {
  const q = normalize(raw);
  if (!q) return "Bạn muốn hỏi gì ạ?";

  if (/^(xin )?chao|^hello|^hi\b/.test(q)) {
    return `Chào ${asker.fullName}! Tôi là trợ lý GymApp. Bạn có thể hỏi, ví dụ:\n• ${SUGGESTIONS.join("\n• ")}`;
  }
  // Hướng dẫn thao tác
  if (/(cach|lam sao|huong dan|the nao de|lam the nao)/.test(q)) {
    if (/bao luu/.test(q)) return T.howTo("baoluu").text;
    if (/huy phieu|huy thu/.test(q)) return T.howTo("huyphieu").text;
    if (/check ?in|vao tap/.test(q)) return T.howTo("checkin").text;
    if (/dang ky|ban goi|gia han/.test(q)) return T.howTo("dangky").text;
    if (/thu tien|in phieu/.test(q)) return T.howTo("thutien").text;
    if (/luong/.test(q)) return T.howTo("luong").text;
  }
  const member = extractMemberKeyword(raw, q);
  if (member && /(hv\d|0\d{9}|hoi vien|tra cuu|tim|khach)/.test(q)) return (await T.memberLookup(asker, member)).text;
  if (/hoa hong/.test(q)) return (await T.myCommission(asker, parsePeriod(q))).text;
  if (/doanh thu|thu duoc bao nhieu/.test(q)) return (await T.revenue(asker, parsePeriod(q))).text;
  if (/cong no|con no|no nhieu/.test(q)) return (await T.debts(asker)).text;
  if (/het han|gia han/.test(q)) return (await T.expiring(asker)).text;
  if (/\bpt\b|ca day|buoi tap rieng/.test(q) && /lich|hom nay|ngay mai|thu|buoi/.test(q)) return (await T.ptSchedule(asker, parseDay(q))).text;
  if (/lich lop|lop (gi|nao)|yoga|zumba|spinning|boxing|body pump|lop nhom/.test(q)) return (await T.classSchedule(asker, parseDay(q))).text;
  if (/goi tap|bang gia|gia goi|goi nao|bao nhieu tien/.test(q)) return (await T.packageList()).text;
  if (/tinh hinh|hom nay (the nao|ra sao|co gi)|check ?in bao nhieu|dang co mat|bao nhieu (luot|nguoi)/.test(q)) return (await T.todayStats(asker)).text;

  return `Xin lỗi, tôi chưa hiểu câu hỏi. Ở chế độ offline tôi trả lời được các câu như:\n• ${SUGGESTIONS.join("\n• ")}`;
}
