// Tiện ích ngày giờ theo múi giờ Việt Nam (UTC+7, không có giờ mùa hè).
// CSDL lưu thời điểm tuyệt đối (UTC); mọi phép "đầu ngày", "tháng" đều quy về giờ VN.

export const TZ = "Asia/Ho_Chi_Minh";
const OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** Lấy các thành phần ngày giờ VN của một thời điểm. */
export function vnParts(d: Date) {
  const v = new Date(d.getTime() + OFFSET_MS);
  return {
    year: v.getUTCFullYear(),
    month: v.getUTCMonth() + 1,
    day: v.getUTCDate(),
    hour: v.getUTCHours(),
    minute: v.getUTCMinutes(),
    weekday: v.getUTCDay(), // 0 = Chủ nhật
  };
}

/** Thời điểm 00:00 giờ VN của ngày (năm, tháng 1-12, ngày). */
export function vnDate(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - OFFSET_MS);
}

export function startOfDay(d: Date) {
  const p = vnParts(d);
  return vnDate(p.year, p.month, p.day);
}

export function today() {
  return startOfDay(new Date());
}

export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * DAY_MS);
}

/** Số ngày giữa hai mốc đầu ngày (b - a). */
export function diffDays(a: Date, b: Date) {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

/** Kỳ dạng YYYY-MM theo giờ VN. */
export function periodOf(d: Date) {
  const p = vnParts(d);
  return `${p.year}-${String(p.month).padStart(2, "0")}`;
}

/** [đầu kỳ, đầu kỳ sau) của kỳ YYYY-MM. */
export function periodRange(period: string) {
  const [y, m] = period.split("-").map(Number);
  const from = vnDate(y, m, 1);
  const to = m === 12 ? vnDate(y + 1, 1, 1) : vnDate(y, m + 1, 1);
  return { from, to, lastDay: addDays(to, -1) };
}

export function addMonthsPeriod(period: string, n: number) {
  const [y, m] = period.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** "yyyy-mm-dd" (input type=date) -> 00:00 giờ VN. */
export function parseDateInput(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return vnDate(y, m, d);
}

/** "yyyy-mm-ddThh:mm" (input type=datetime-local) -> thời điểm giờ VN. */
export function parseDateTimeInput(s: string) {
  const [date, time] = s.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return vnDate(y, m, d, hh, mm);
}

/** Date -> "yyyy-mm-dd" theo giờ VN (giá trị cho input type=date). */
export function toDateInput(d: Date) {
  const p = vnParts(d);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function toDateTimeInput(d: Date) {
  const p = vnParts(d);
  return `${toDateInput(d)}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** Thứ Hai đầu tuần chứa ngày d. */
export function startOfWeek(d: Date) {
  const s = startOfDay(d);
  const wd = vnParts(s).weekday;
  return addDays(s, wd === 0 ? -6 : 1 - wd);
}
