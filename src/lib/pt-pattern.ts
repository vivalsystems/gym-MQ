import { vnParts } from "./dates";

// Khung giờ PT cố định (BR-33): các thứ trong tuần + giờ bắt đầu + thời lượng. Không phụ thuộc CSDL nên dùng được cả ở trình duyệt.

export type PtPattern = { weekdays: number[]; startTime: string; durationMin: number };

/** Thứ tự hiển thị: Thứ 2 đến Chủ nhật. Giá trị theo vnParts().weekday, 0 = Chủ nhật. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
export const WEEKDAY_SHORT: Record<number, string> = { 1: "T2", 2: "T3", 3: "T4", 4: "T5", 5: "T6", 6: "T7", 0: "CN" };
export const PT_DURATIONS = [60, 90];
/** Giờ bắt đầu chọn được trên form: 05:00 đến 21:30, cách 30 phút. */
export const START_TIMES = Array.from({ length: 34 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

const order = (d: number) => (d === 0 ? 7 : d);
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** Trả về lỗi tiếng Việt, hoặc null nếu khung giờ hợp lệ. */
export function patternError(p: PtPattern): string | null {
  if (p.weekdays.length === 0) return "Chọn ít nhất một thứ trong tuần";
  if (p.weekdays.some((d) => !WEEKDAYS.includes(d))) return "Thứ trong tuần không hợp lệ";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.startTime)) return "Chọn giờ tập";
  if (!PT_DURATIONS.includes(p.durationMin)) return "Thời lượng buổi tập không hợp lệ";
  if (minutes(p.startTime) + p.durationMin > 24 * 60) return "Buổi tập phải kết thúc trong ngày";
  return null;
}

export const sortWeekdays = (days: number[]) => [...new Set(days)].sort((a, b) => order(a) - order(b));
export const encodeWeekdays = (days: number[]) => sortWeekdays(days).join(",");
export const decodeWeekdays = (s: string) => s.split(",").map(Number);

/** "Thứ 2, 4, 6 và Chủ nhật lúc 18:00 (60 phút)" */
export function describePattern(p: PtPattern) {
  const days = sortWeekdays(p.weekdays);
  const week = days.filter((d) => d !== 0).map((d) => d + 1);
  const parts = [week.length ? `Thứ ${week.join(", ")}` : null, days.includes(0) ? "Chủ nhật" : null].filter(Boolean);
  return `${parts.join(" và ")} lúc ${p.startTime} (${p.durationMin} phút)`;
}

/** Khung giờ lưu trên đăng ký gói hoặc yêu cầu; null khi gói xếp từng buổi. */
export function subPattern(s: { ptWeekdays: string | null; ptStartTime: string | null; ptDurationMin: number | null }): PtPattern | null {
  if (!s.ptWeekdays || !s.ptStartTime || !s.ptDurationMin) return null;
  return { weekdays: decodeWeekdays(s.ptWeekdays), startTime: s.ptStartTime, durationMin: s.ptDurationMin };
}

/** Buổi tập của khung giờ trong ngày `day` (00:00 giờ VN), hoặc null nếu ngày đó không thuộc khung. */
export function slotOn(day: Date, p: PtPattern): Date | null {
  return p.weekdays.includes(vnParts(day).weekday) ? new Date(day.getTime() + minutes(p.startTime) * 60_000) : null;
}

/** Đọc khung giờ từ form: các ô weekdays, startTime, durationMin. */
export function patternFromForm(fd: FormData): PtPattern {
  return {
    weekdays: sortWeekdays(fd.getAll("weekdays").map(Number)),
    startTime: String(fd.get("startTime") ?? ""),
    durationMin: Number(fd.get("durationMin") ?? 60),
  };
}
