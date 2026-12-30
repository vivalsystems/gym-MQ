import type { SettingKey } from "./settings";
import { num } from "./format";
import { BusinessError } from "./services/errors";

// Trang Tham số: chia nhóm, cách hiển thị và cách đọc giá trị người dùng nhập (GYM-TK-06).
// Hàm thuần, không đọc CSDL.

export type SettingGroup = { id: string; title: string; note?: string; keys: SettingKey[] };

export const SETTING_GROUPS: SettingGroup[] = [
  { id: "phong-gym", title: "Thông tin phòng gym", note: "In trên phiếu thu hoặc hiện cho khách", keys: ["GYM_NAME", "GYM_ADDRESS", "GYM_PHONE", "GYM_OPEN_HOURS"] },
  { id: "ban-hang", title: "Bán hàng, hoa hồng", keys: ["MAX_DISCOUNT_RATE", "SALE_COMMISSION_RATE", "PT_COMMISSION_RATE"] },
  { id: "cham-cong", title: "Chấm công, thưởng", keys: ["STANDARD_WORK_DAYS", "WORK_START_TIME", "LATE_GRACE_MINUTES", "ATTENDANCE_BONUS", "ATTENDANCE_BONUS_DEDUCT_PER_LATE"] },
  { id: "bao-luu", title: "Bảo lưu gói", keys: ["FREEZE_MIN_DAYS", "FREEZE_MAX_DAYS", "FREEZE_MAX_TIMES"] },
  { id: "lich-pt", title: "Buổi PT vắng, báo nghỉ", keys: ["PT_ABSENCE_NOTICE_HOURS", "PT_NO_SHOW_CHARGE", "PT_NO_SHOW_COMMISSION_SHARE"] },
  { id: "cong-hoi-vien", title: "Cổng hội viên", keys: ["SELF_BOOKING_DAYS_AHEAD", "SELF_CANCEL_HOURS", "PORTAL_ACTIVATION_HOURS", "QR_TTL_SECONDS", "FEEDBACK_WINDOW_DAYS", "FEEDBACK_MIN_MEMBERS"] },
  {
    id: "giu-chan",
    title: "Nhắc hết hạn, giữ chân hội viên",
    keys: ["EXPIRY_WARNING_DAYS", "RENEWAL_GRACE_DAYS", "RISK_ABSENT_DAYS_MEDIUM", "RISK_ABSENT_DAYS_HIGH", "RISK_RECENT_DAYS", "RISK_BASELINE_DAYS", "RISK_DROP_RATE"],
  },
  { id: "dang-nhap", title: "Bảo vệ đăng nhập", note: "Thường để nguyên", keys: ["LOGIN_MAX_FAILS", "LOGIN_MAX_FAILS_PER_IP", "LOGIN_LOCK_MINUTES"] },
];

/** Các nhóm theo thứ tự hiển thị; tham số mới chưa xếp nhóm vẫn hiện ở nhóm "Khác", không bị mất khỏi trang. */
export function groupSettings(all: readonly SettingKey[]): SettingGroup[] {
  const placed = new Set(SETTING_GROUPS.flatMap((g) => g.keys));
  const rest = all.filter((k) => !placed.has(k));
  return rest.length ? [...SETTING_GROUPS, { id: "khac", title: "Khác", keys: rest }] : SETTING_GROUPS;
}

export type SettingKind = "text" | "time" | "yesno" | "percent" | "number";

const PERCENT: readonly string[] = ["PT_NO_SHOW_COMMISSION_SHARE"];
/** Bằng 0 thì khóa hết đăng nhập, mã hết hạn ngay hoặc chia cho 0. */
const POSITIVE: readonly string[] = ["STANDARD_WORK_DAYS", "RISK_RECENT_DAYS", "RISK_BASELINE_DAYS", "LOGIN_MAX_FAILS", "LOGIN_MAX_FAILS_PER_IP", "LOGIN_LOCK_MINUTES", "PORTAL_ACTIVATION_HOURS", "QR_TTL_SECONDS"];

export function settingKind(key: string): SettingKind {
  if (key.startsWith("GYM_")) return "text";
  if (key === "WORK_START_TIME") return "time";
  if (key === "PT_NO_SHOW_CHARGE") return "yesno";
  return key.endsWith("_RATE") || PERCENT.includes(key) ? "percent" : "number";
}

/** 0.07 * 100 = 7.000000000000001 nên phải làm tròn. */
const toPercent = (value: string) => Number((Number(value) * 100).toFixed(4));

/** Giá trị lưu trong CSDL -> chữ hiện trên trang, kèm đơn vị: "0.05" -> "5%", "300000" -> "300.000 đồng/tháng". */
export function showSetting(key: string, value: string, unit?: string | null) {
  switch (settingKind(key)) {
    case "percent": return `${num(toPercent(value))}%`;
    case "yesno": return value === "1" ? "Có" : "Không";
    case "number": return [num(Number(value)), unit].filter(Boolean).join(" ");
    default: return value;
  }
}

/** Giá trị lưu trong CSDL -> nội dung điền sẵn trong ô nhập. */
export function settingInput(key: string, value: string) {
  const kind = settingKind(key);
  return kind === "percent" ? num(toPercent(value)) : kind === "number" ? num(Number(value)) : value;
}

/** Số kiểu Việt Nam: "500.000" là năm trăm nghìn, "5,5" và "5.5" là năm phẩy năm. Sai dạng trả về NaN. */
function readNumber(raw: string) {
  const s = raw.replace(/\s/g, "");
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replaceAll(".", "").replace(",", "."));
  return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(",", ".")) : NaN;
}

/** Nội dung người dùng nhập -> giá trị lưu trong CSDL. Tỷ lệ nhập theo phần trăm, lưu dạng 0.05 như cũ. */
export function parseSetting(key: string, raw: string): string {
  const input = raw.trim();
  const fail = (message: string): never => { throw new BusinessError(message); };
  switch (settingKind(key)) {
    case "text": return input;
    case "time": return /^([01]\d|2[0-3]):[0-5]\d$/.test(input) ? input : fail("Giờ có dạng HH:MM, ví dụ 08:00");
    case "yesno": return input === "0" || input === "1" ? input : fail("Chọn Có hoặc Không");
    case "percent": {
      const n = readNumber(input.replace(/%$/, ""));
      if (Number.isNaN(n)) fail("Giá trị phải là số phần trăm, ví dụ 5");
      if (n > 0 && n < 1) fail("Nhập theo phần trăm: 5 nghĩa là 5%, không nhập 0,05");
      if (n > 100) fail("Tỷ lệ không được quá 100%");
      return String(Number((n / 100).toFixed(6)));
    }
    case "number": {
      const n = readNumber(input);
      if (Number.isNaN(n)) fail("Giá trị phải là số, không âm, ví dụ 500.000");
      if (n === 0 && POSITIVE.includes(key)) fail("Giá trị phải lớn hơn 0");
      return String(n);
    }
  }
}

/** Bỏ phần chú thích trong ngoặc ở cuối mô tả: đã có đơn vị % và nhãn trạng thái thay cho nó. */
export const settingLabel = (description: string) => description.replace(/\s*\([^()]*\)$/, "");
