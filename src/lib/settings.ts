import { db, type Tx } from "./db";

// Đọc tham số nghiệp vụ theo ngày hiệu lực (GYM-TK-06).
// Quy tắc: lấy bản ghi cùng key có effectiveFrom <= ngày cần tính, mới nhất.

export const SETTING_KEYS = [
  "SALE_COMMISSION_RATE",
  "PT_COMMISSION_RATE",
  "MAX_DISCOUNT_RATE",
  "STANDARD_WORK_DAYS",
  "WORK_START_TIME",
  "LATE_GRACE_MINUTES",
  "ATTENDANCE_BONUS",
  "ATTENDANCE_BONUS_DEDUCT_PER_LATE",
  "EXPIRY_WARNING_DAYS",
  "RENEWAL_GRACE_DAYS",
  "RISK_ABSENT_DAYS_MEDIUM",
  "RISK_ABSENT_DAYS_HIGH",
  "RISK_RECENT_DAYS",
  "RISK_BASELINE_DAYS",
  "RISK_DROP_RATE",
  "GYM_NAME",
  "GYM_ADDRESS",
  "GYM_PHONE",
  "GYM_OPEN_HOURS",
  "FREEZE_MIN_DAYS",
  "FREEZE_MAX_DAYS",
  "FREEZE_MAX_TIMES",
  "LOGIN_MAX_FAILS",
  "LOGIN_MAX_FAILS_PER_IP",
  "LOGIN_LOCK_MINUTES",
  "PORTAL_ACTIVATION_HOURS",
  "QR_TTL_SECONDS",
  "SELF_BOOKING_DAYS_AHEAD",
  "SELF_CANCEL_HOURS",
  "PT_ABSENCE_NOTICE_HOURS",
  "PT_NO_SHOW_CHARGE",
  "PT_NO_SHOW_COMMISSION_SHARE",
  "FEEDBACK_WINDOW_DAYS",
  "FEEDBACK_MIN_MEMBERS",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export async function getSetting(key: SettingKey, at: Date = new Date(), client: Tx | typeof db = db) {
  const row = await client.setting.findFirst({
    where: { key, effectiveFrom: { lte: at } },
    orderBy: { effectiveFrom: "desc" },
  });
  if (!row) throw new Error(`Chưa khai báo tham số ${key} hiệu lực tại ${at.toISOString()}`);
  return row.value;
}

export async function getNumber(key: SettingKey, at: Date = new Date(), client: Tx | typeof db = db) {
  const v = Number(await getSetting(key, at, client));
  if (Number.isNaN(v)) throw new Error(`Tham số ${key} không phải số`);
  return v;
}
