import { z } from "zod";
import { zodMessage } from "./form-errors";
import { BusinessError } from "./services/errors";

// Kết quả trả về của mọi Server Action dùng với <ActionForm>.
/**
 * `stale`: trang trên trình duyệt là bản cũ, cần tải lại. `build`: bản phần mềm của máy chủ đã trả lời, <ActionForm> so với bản của trang.
 * `next`: bước tiếp theo sau khi thành công, hiện thành nút cạnh thông báo. `copy`: tin nhắn soạn sẵn để gửi khách.
 */
export type ActionState = { error?: string | null; ok?: string | null; at?: number; stale?: boolean; build?: string; next?: { label: string; href: string; newTab?: boolean }; copy?: string };
type Done = Pick<ActionState, "next" | "copy"> & { ok: string };
export const initialState: ActionState = {};

/** Chạy một thao tác, chuyển lỗi nghiệp vụ / lỗi dữ liệu thành thông báo hiển thị được. */
export async function run(fn: () => Promise<string | Done | void>): Promise<ActionState> {
  return { ...(await attempt(fn)), build: process.env.APP_BUILD };
}

async function attempt(fn: () => Promise<string | Done | void>): Promise<ActionState> {
  try {
    const ok = await fn();
    if (typeof ok === "object") return { ...ok, at: Date.now() };
    return { ok: ok ?? "Đã lưu", at: Date.now() };
  } catch (e) {
    if (e instanceof z.ZodError) return { ...zodMessage(e), at: Date.now() };
    if (e instanceof BusinessError) return { error: e.message, at: Date.now() };
    if (e instanceof Error && /quyền|đăng nhập/.test(e.message)) return { error: e.message, at: Date.now() };
    // Lỗi trùng khóa duy nhất của Prisma
    if (typeof e === "object" && e && "code" in e && (e as { code: string }).code === "P2002") {
      return { error: "Dữ liệu bị trùng (mã, số điện thoại hoặc tên đăng nhập đã tồn tại)", at: Date.now() };
    }
    console.error(e);
    return { error: "Có lỗi hệ thống, vui lòng thử lại", at: Date.now() };
  }
}

/**
 * Tham số gắn bằng .bind(...) vào Server Action vẫn do trình duyệt gửi lên, có thể bị sửa (BR-25, ADR-006).
 * Kiểu TypeScript chỉ kiểm tra lúc biên dịch; giá trị dạng liệt kê phải kiểm tra lại lúc chạy.
 */
export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new BusinessError("Tham số không hợp lệ");
  return value as T;
}

// Bộ chuyển đổi dữ liệu form dùng chung với zod
export const zMoney = (label: string) =>
  z.coerce
    .number({ message: `${label} phải là số` })
    .int(`${label} phải là số nguyên`)
    .min(0, `${label} không được âm`);
export const zId = (label: string) => z.coerce.number({ message: `Chưa chọn ${label}` }).int().positive(`Chưa chọn ${label}`);
/** Danh sách ô tích cùng tên (đọc bằng fd.getAll) */
export const zIds = (label: string) => z.array(zId(label)).min(1, `Chọn ít nhất một ${label}`).max(20);
export const zOptId = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().positive().nullable());
export const zText = (label: string, min = 1) => z.string().trim().min(min, `Nhập ${label}`);
export const zOptText = z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null), z.string().nullable());
/** Khóa chống gửi lặp (BR-24): UUID do trang sinh khi hiển thị form, gửi kèm trong trường ẩn requestKey. */
export const zRequestKey = z.preprocess((v) => (typeof v === "string" && v !== "" ? v : null), z.uuid().nullable());
export const zDate = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `Nhập ${label}`);

export function formObject(fd: FormData) {
  return Object.fromEntries(fd.entries());
}
