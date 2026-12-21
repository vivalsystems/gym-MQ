/**
 * Giới hạn tần suất đơn giản trong bộ nhớ (một tiến trình máy chủ, đủ cho quy mô một phòng gym).
 * Dùng cho trang tư vấn công khai: chống spam câu hỏi và chống dò mã hội viên/số điện thoại.
 */
const buckets = new Map<string, number[]>();

/** true nếu còn được phép; ghi nhận một lượt. */
export function hit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    buckets.set(key, list);
    return false;
  }
  list.push(now);
  buckets.set(key, list);
  if (buckets.size > 10_000) buckets.clear(); // phòng rò bộ nhớ
  return true;
}
