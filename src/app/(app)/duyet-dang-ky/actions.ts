"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formObject, run, zDate, zId, zIds, zOptId, type ActionState } from "@/lib/action";
import { logAction } from "@/lib/audit-log";
import { requireRole } from "@/lib/auth";
import { parseDateInput } from "@/lib/dates";
import { fmtDateTime, money } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { patternFromForm } from "@/lib/pt-pattern";
import { approveRegistration, rejectRegistration } from "@/lib/services/registration";

const schema = z.object({ startDate: zDate("ngày bắt đầu"), trainerId: zOptId });

/** BR-36, BR-37: duyệt đăng ký. Mã kích hoạt (khi khách chưa có mật khẩu) chỉ hiện một lần trong kết quả, không ghi vào nhật ký. */
export async function approveAction(id: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.registrationHandle);
    const d = schema.parse(formObject(fd));
    const r = await approveRegistration({
      id: zId("đăng ký").parse(id), packageIds: zIds("gói tập").parse(fd.getAll("packageIds")), startDate: parseDateInput(d.startDate), trainerId: d.trainerId,
      ptPattern: fd.get("fixedSchedule") ? patternFromForm(fd) : null, staff: { name: s.fullName, employeeId: s.employeeId },
    });
    const { member, items, activation } = r;
    const codes = items.map((x) => x.sub.code).join(", ");
    await logAction(s, "APPROVE", "OnlineRegistration", id, `Duyệt đăng ký trực tuyến #${id}: hội viên ${member.code}, đăng ký ${codes}`);
    for (const { sub, payment } of items) {
      if (payment) await logAction(s, "CREATE", "Payment", payment.code, `Phiếu thu giả định ${payment.code}: ${payment.amount} đ`, { subscriptionId: sub.id, method: "ASSUMED" });
    }
    if (activation) await logAction(s, "ISSUE_CODE", "MemberAccount", member.code, `Cấp mã kích hoạt cổng hội viên cho ${member.code}`);
    else await logAction(s, "ACTIVATE", "MemberAccount", member.code, `Mở cổng hội viên cho ${member.code} bằng mật khẩu khách đặt khi đăng ký`);
    return [
      `Đã tạo hội viên ${member.code} với ${items.length} gói:`,
      ...items.map(({ sub, payment }) => `- ${sub.packageName} (${sub.code})${payment ? `, phiếu thu giả định ${payment.code}: ${money(payment.amount)}` : ""}`),
      r.planText && `${r.planText}.`,
      activation
        ? `Mã kích hoạt: ${activation.code.slice(0, 4)} ${activation.code.slice(4)} (dùng một lần, đến ${fmtDateTime(activation.expiresAt)}). Mã chỉ hiện lần này, đọc cho khách kèm mã hội viên.`
        : `Khách đăng nhập cổng hội viên được ngay bằng số ${member.phone} hoặc mã ${member.code}, với mật khẩu đã đặt khi đăng ký.`,
    ].filter(Boolean).join("\n");
  });
  if (!res.error) revalidatePath("/", "layout");
  return res;
}

export async function rejectAction(id: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.registrationHandle);
    const rid = zId("đăng ký").parse(id);
    await rejectRegistration(rid, String(fd.get("reason") ?? ""), s.fullName);
    await logAction(s, "REJECT", "OnlineRegistration", rid, `Từ chối đăng ký trực tuyến #${rid}, đã xóa họ tên, số điện thoại và mật khẩu`);
    return "Đã từ chối";
  });
  if (!res.error) revalidatePath("/", "layout");
  return res;
}
