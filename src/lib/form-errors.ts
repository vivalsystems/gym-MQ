import { z } from "zod";

// Thông báo lỗi dữ liệu form. Schema nào quên ghi câu báo lỗi thì dùng câu tiếng Việt ở đây, không để lộ câu tiếng Anh của zod.

/** Hiện khi form gửi lên thiếu hẳn một ô mà máy chủ cần. */
export const STALE_PAGE = "Trang đang mở là bản cũ vì phần mềm vừa được nâng cấp. Vui lòng tải lại trang (phím F5) rồi gửi lại.";

/**
 * Ô chữ, ô chọn để trống vẫn gửi lên chuỗi rỗng. Thiếu hẳn (undefined) nghĩa là trang trên trình duyệt không có ô đó:
 * trang mở từ trước lần nâng cấp thêm ô.
 */
function fallback(iss: z.core.$ZodRawIssue): string {
  if (iss.input === undefined && (iss.code === "invalid_type" || iss.code === "invalid_value")) return STALE_PAGE;
  if (iss.code === "too_big" && iss.origin === "string") return `Nội dung nhập quá dài (tối đa ${iss.maximum} ký tự)`;
  if (iss.code === "too_big" && iss.origin === "array") return `Chọn tối đa ${iss.maximum} mục`;
  return "Có ô nhập chưa đúng, vui lòng kiểm tra lại";
}

// Câu ghi trong schema được ưu tiên hơn câu chung này
z.config({ customError: fallback });

/** Gộp lỗi của zod thành một câu hiển thị được, mỗi ý một lần. */
export function zodMessage(e: z.ZodError): { error: string; stale?: true } {
  const messages = [...new Set(e.issues.map((i) => i.message))];
  // Trang cũ thì các lỗi còn lại không sửa được trên trang đó, chỉ cần báo tải lại
  return messages.includes(STALE_PAGE) ? { error: STALE_PAGE, stale: true } : { error: messages.join("; ") };
}
