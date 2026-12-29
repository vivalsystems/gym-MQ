/**
 * Bộ hàm tra cứu cho chatbot tư vấn KHÁCH HÀNG (người chưa là hội viên hoặc đã là hội viên).
 * Dùng chung cho chế độ offline và chế độ Gemini. Không hàm nào thay đổi dữ liệu.
 *
 * Chia hai nhóm:
 *  - Thông tin công khai (gói tập, giá, lịch lớp, giờ mở cửa, cách đăng ký): được phép đưa cho Gemini.
 *  - Thông tin cá nhân của hội viên (memberStatus): chỉ xử lý cục bộ, KHÔNG BAO GIỜ gửi sang Gemini
 *    (xem index.ts). Phải nhập đúng cả mã hội viên lẫn số điện thoại đã đăng ký.
 */
import { db } from "../db";
import { addDays, startOfDay } from "../dates";
import { fmtDate, fmtTime, money } from "../format";
import { SUB_STATUS_LABEL } from "../constants";
import { getSetting } from "../settings";
import { classTypeNames } from "../services/packages";
import { packageSummary } from "../package-access";
import { paidMap, syncSubscriptionStatuses } from "../services/subscription";

export type ToolResult = { text: string };

/** Câu trả lời chứa dữ liệu cá nhân luôn bắt đầu bằng cụm này, để lọc khỏi lịch sử trước khi gửi AI. */
export const PRIVATE_MARK = "Thông tin gói của hội viên";

const setting = (k: Parameters<typeof getSetting>[0], fallback: string) => getSetting(k).catch(() => fallback);

export async function packageList(): Promise<ToolResult> {
  const [pkgs, names] = await Promise.all([db.package.findMany({ where: { isActive: true }, orderBy: { price: "asc" } }), classTypeNames()]);
  if (pkgs.length === 0) return { text: "Hiện phòng tập chưa mở bán gói nào, anh/chị vui lòng liên hệ lễ tân." };
  return {
    text:
      "Các gói tập đang mở bán:\n" +
      pkgs.map((p) => `• ${p.name}: ${money(p.price)}. ${packageSummary(p, names)}`).join("\n") +
      "\nCó thể đăng ký nhiều gói cùng lúc, ví dụ gói tập tự do kèm gói lớp nhóm.",
  };
}

/** Lịch lớp nhóm công khai: giờ, tên lớp, HLV, phòng, số chỗ còn trống (không lộ ai đã đặt). */
export async function classSchedule(day: Date): Promise<ToolResult> {
  const d = startOfDay(day);
  const list = await db.classSession.findMany({
    where: { startAt: { gte: d, lt: addDays(d, 1) }, status: { not: "CANCELLED" } },
    include: { classType: true, trainer: true, _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } } },
    orderBy: { startAt: "asc" },
  });
  if (list.length === 0) return { text: `Ngày ${fmtDate(d)} không có lớp nhóm nào.` };
  return {
    text:
      `Lịch lớp nhóm ngày ${fmtDate(d)}:\n` +
      list.map((c) => `• ${fmtTime(c.startAt)} ${c.classType.name}, HLV ${c.trainer.fullName}, ${c.room}, còn ${Math.max(c.capacity - c._count.bookings, 0)}/${c.capacity} chỗ`).join("\n"),
  };
}

export async function gymInfo(): Promise<ToolResult> {
  const [name, address, phone, hours] = await Promise.all([
    setting("GYM_NAME", "Phòng tập"),
    setting("GYM_ADDRESS", ""),
    setting("GYM_PHONE", ""),
    setting("GYM_OPEN_HOURS", ""),
  ]);
  return {
    text: [
      name,
      hours && `Giờ mở cửa: ${hours}`,
      address && `Địa chỉ: ${address}`,
      phone && `Hotline: ${phone}`,
    ].filter(Boolean).join("\n"),
  };
}

export async function howToRegister(): Promise<ToolResult> {
  const phone = await setting("GYM_PHONE", "");
  return {
    text:
      "Cách đăng ký hội viên:\n" +
      "Đăng ký trực tuyến: mở trang /dang-ky, điền họ tên, số điện thoại, gói, giờ muốn tập và tự đặt mật khẩu. Lễ tân gọi lại xác nhận, duyệt xong là đăng nhập được cổng hội viên.\n" +
      "Hoặc đăng ký tại quầy:\n" +
      "1. Đến quầy lễ tân, mang theo CCCD và số điện thoại.\n" +
      "2. Chọn gói tập (có thể hỏi tôi \"bảng giá\" để xem trước), nhân viên tư vấn sẽ hỗ trợ chọn gói phù hợp.\n" +
      "3. Thanh toán (tiền mặt, chuyển khoản hoặc thẻ), có thể trả trước một phần và trả nốt sau. Lễ tân in phiếu thu cho anh/chị.\n" +
      "4. Nhận mã hội viên (dạng HV0001) để check-in và tra cứu gói." +
      (phone ? `\nCần tư vấn trước, anh/chị gọi ${phone}.` : ""),
  };
}

/**
 * Hội viên tự tra cứu gói của mình. Xác thực tối thiểu: mã hội viên VÀ số điện thoại phải khớp cùng một hồ sơ.
 * Sai thì trả câu chung chung, không tiết lộ mã hay số nào đúng.
 */
export async function memberStatus(code: string, phone: string): Promise<ToolResult> {
  await syncSubscriptionStatuses();
  const m = await db.member.findFirst({
    where: { code: code.trim().toUpperCase(), phone: phone.replace(/\D/g, "") },
    include: { subscriptions: { where: { status: { not: "CANCELLED" } }, include: { package: true }, orderBy: { endDate: "desc" } } },
  });
  if (!m) return { text: "Mã hội viên và số điện thoại không khớp. Anh/chị kiểm tra lại, hoặc liên hệ lễ tân để được hỗ trợ." };
  const paid = await paidMap(m.subscriptions.map((s) => s.id));
  const debt = m.subscriptions.reduce((x, s) => x + s.finalAmount - (paid.get(s.id) ?? 0), 0);
  const active = m.subscriptions.filter((s) => s.status === "ACTIVE" || s.status === "FROZEN");
  const lines = active.map(
    (s) => `• ${s.packageName}: ${SUB_STATUS_LABEL[s.status].toLowerCase()}, hết hạn ${fmtDate(s.endDate)}${s.sessionsTotal ? `, còn ${s.sessionsTotal - s.sessionsUsed}/${s.sessionsTotal} buổi PT` : ""}`,
  );
  return {
    text:
      `${PRIVATE_MARK} ${m.code}:\n` +
      (lines.length ? lines.join("\n") : "• Hiện không có gói còn hiệu lực. Anh/chị có thể hỏi \"bảng giá\" để gia hạn.") +
      (debt > 0 ? `\n• Số tiền còn phải thanh toán: ${money(debt)}` : ""),
  };
}
