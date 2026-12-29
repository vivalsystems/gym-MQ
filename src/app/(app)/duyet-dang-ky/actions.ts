"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formObject, run, zDate, zId, zIds, zOptId, type ActionState } from "@/lib/action";
import { logAction } from "@/lib/audit-log";
import { requireRole } from "@/lib/auth";
import { parseDateInput } from "@/lib/dates";
import { fmtDateTime, money } from "@/lib/format";
import { siteOrigin } from "@/lib/origin";
import { ACTION_ROLES } from "@/lib/permissions";
import { patternFromForm } from "@/lib/pt-pattern";
import { approveRegistration, rejectRegistration } from "@/lib/services/registration";
import { getSetting } from "@/lib/settings";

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
    const maKichHoat = activation && `${activation.code.slice(0, 4)} ${activation.code.slice(4)}`;
    const ok = [
      `Đã tạo hội viên ${member.code} với ${items.length} gói:`,
      ...items.map(({ sub, payment }) => `- ${sub.packageName} (${sub.code})${payment ? `, phiếu thu giả định ${payment.code}: ${money(payment.amount)}` : ""}`),
      r.planText && `${r.planText}.`,
      activation
        ? `Mã kích hoạt: ${maKichHoat} (dùng một lần, đến ${fmtDateTime(activation.expiresAt)}). Mã chỉ hiện lần này, đọc cho khách kèm mã hội viên.`
        : `Khách đăng nhập cổng hội viên được ngay bằng số ${member.phone} hoặc mã ${member.code}, với mật khẩu đã đặt khi đăng ký.`,
    ].filter(Boolean).join("\n");
    // Bước tiếp theo (GYM-TK-04 mục 6.2): tin nhắn soạn sẵn gửi khách, không bao giờ chứa mật khẩu
    const gym = await getSetting("GYM_NAME").catch(() => "Phòng gym");
    const copy = activation
      ? `${gym}: đăng ký của anh/chị đã được duyệt. Mở ${await siteOrigin()}/hoi-vien/kich-hoat, nhập mã hội viên ${member.code} và mã kích hoạt ${maKichHoat} để đặt mật khẩu. Mã dùng một lần, đến ${fmtDateTime(activation.expiresAt)}.`
      : `${gym}: đăng ký của anh/chị đã được duyệt. Mở ${await siteOrigin()}/hoi-vien/dang-nhap, đăng nhập bằng số ${member.phone} hoặc mã ${member.code} và mật khẩu anh/chị đã đặt khi đăng ký để xem gói và lịch tập.`;
    return { ok, copy };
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
