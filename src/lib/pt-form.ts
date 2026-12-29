import "server-only";
import type { SlotSearch } from "@/components/pt-slot-picker";
import { zDate, zId } from "./action";
import { parseDateInput } from "./dates";
import { zodMessage } from "./form-errors";
import { patternFromForm } from "./pt-pattern";
import { BusinessError } from "./services/errors";
import { blockedText, type ScheduleOptions } from "./services/pt-schedule";
import { ZodError } from "zod";

// Dùng chung cho form khung giờ PT của lễ tân và của cổng hội viên.

/** Đọc phương án khung giờ từ form có <PtSlotPicker fromDate>. */
export function proposalFromForm(fd: FormData) {
  return {
    pattern: patternFromForm(fd),
    trainerId: zId("HLV").parse(fd.get("trainerId")),
    fromDate: parseDateInput(zDate("ngày áp dụng").parse(fd.get("fromDate"))),
  };
}

/** HLV đang chọn trong form khi bấm "Kiểm tra HLV rảnh" (có thể chưa chọn). */
export const chosenTrainer = (fd: FormData) => Number(fd.get("trainerId")) || null;

/** Chạy tìm kiếm, đổi kết quả thành chữ cho giao diện. Lỗi nghiệp vụ trả về để hiển thị. */
export async function slotSearch(fn: () => Promise<ScheduleOptions>): Promise<SlotSearch> {
  try {
    const r = await fn();
    return {
      count: r.count,
      otherTimes: r.otherTimes,
      trainers: r.trainers.map((t) => ({
        id: t.id,
        fullName: t.fullName,
        free: t.blocked.length === 0 && t.missing === 0,
        hint: t.missing > 0 ? `xếp được ${t.scheduled}/${r.count} buổi trong hạn gói`
          : t.blocked.length > 0 ? `xếp đủ ${r.count} buổi, dời ${t.blocked.length} ngày vướng`
          : `rảnh đủ ${r.count} buổi`,
        detail: t.blocked.length > 0 ? `Ngày vướng: ${blockedText(t.blocked)}.` : null,
      })),
    };
  } catch (e) {
    if (e instanceof BusinessError) return { error: e.message };
    if (e instanceof ZodError) return { error: zodMessage(e).error };
    if (e instanceof Error && /quyền|đăng nhập/.test(e.message)) return { error: e.message };
    console.error(e);
    return { error: "Có lỗi hệ thống, vui lòng thử lại" };
  }
}
