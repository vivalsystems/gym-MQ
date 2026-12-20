/**
 * Bộ hàm tra cứu cho trợ lý (chatbot). Dùng chung cho chế độ offline và chế độ Gemini.
 * Mỗi hàm tự kiểm tra vai trò người hỏi: trợ lý chỉ trả lời trong phạm vi quyền của người dùng
 * (giống ma trận GYM-TK-04), không bao giờ thay đổi dữ liệu.
 */
import { db } from "../db";
import { addDays, addMonthsPeriod, periodOf, periodRange, startOfDay, today } from "../dates";
import { fmtDate, fmtPeriod, fmtTime, money } from "../format";
import { PACKAGE_TYPE_LABEL, SUB_STATUS_LABEL, type Role } from "../constants";
import { getNumber } from "../settings";
import { paidMap, syncSubscriptionStatuses } from "../services/subscription";
import { debtList, expiringSoon } from "../services/report";

export type Asker = { role: Role; employeeId: number | null; fullName: string };
export type ToolResult = { text: string; data?: unknown };

const FINANCE: Role[] = ["ADMIN", "ACCOUNTANT"];
const deny = (what: string): ToolResult => ({ text: `Xin lỗi, vai trò của bạn không được xem ${what}.` });

export async function memberLookup(a: Asker, keyword: string): Promise<ToolResult> {
  await syncSubscriptionStatuses();
  const k = keyword.trim();
  if (!k) return { text: "Bạn cho tôi mã hội viên (HV0001), số điện thoại hoặc tên nhé." };
  const members = await db.member.findMany({
    where: { OR: [{ code: k.toUpperCase() }, { phone: { contains: k } }, { fullName: { contains: k } }] },
    include: { subscriptions: { where: { status: { not: "CANCELLED" } }, include: { package: true }, orderBy: { endDate: "desc" } } },
    take: 5,
  });
  if (members.length === 0) return { text: `Không tìm thấy hội viên nào khớp "${k}".` };
  // HLV không xem tiền; Sale chỉ xem công nợ của đăng ký do mình bán (BR-21)
  const showMoney = a.role !== "TRAINER";
  const countsFor = (s: { saleEmployeeId: number | null }) => a.role !== "SALES" || s.saleEmployeeId === a.employeeId;
  const paid = await paidMap(members.flatMap((m) => m.subscriptions.map((s) => s.id)));
  const lines = members.map((m) => {
    const cur = m.subscriptions.find((s) => s.status === "ACTIVE" || s.status === "FROZEN");
    const debt = m.subscriptions.filter(countsFor).reduce((x, s) => x + s.finalAmount - (paid.get(s.id) ?? 0), 0);
    const pkg = cur
      ? `${cur.package.name}, ${SUB_STATUS_LABEL[cur.status].toLowerCase()}, hết hạn ${fmtDate(cur.endDate)}${cur.sessionsTotal ? `, còn ${cur.sessionsTotal - cur.sessionsUsed} buổi PT` : ""}`
      : "không có gói còn hiệu lực";
    return `• ${m.fullName} (${m.code}, ${m.phone}): ${pkg}${showMoney && debt > 0 ? `; còn nợ ${money(debt)}` : ""}`;
  });
  return { text: lines.join("\n"), data: members.map((m) => m.code) };
}

export async function packageList(): Promise<ToolResult> {
  const pkgs = await db.package.findMany({ where: { isActive: true }, orderBy: { price: "asc" } });
  return {
    text: "Các gói đang bán:\n" + pkgs.map((p) => `• ${p.name} (${PACKAGE_TYPE_LABEL[p.type]}): ${money(p.price)}, ${p.sessions ? `${p.sessions} buổi, ` : ""}dùng trong ${p.durationDays} ngày`).join("\n"),
  };
}

export async function classSchedule(_a: Asker, day: Date): Promise<ToolResult> {
  const d = startOfDay(day);
  const list = await db.classSession.findMany({
    where: { startAt: { gte: d, lt: addDays(d, 1) }, status: { not: "CANCELLED" } },
    include: { classType: true, trainer: true, _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } } },
    orderBy: { startAt: "asc" },
  });
  if (list.length === 0) return { text: `Ngày ${fmtDate(d)} không có lớp nhóm nào.` };
  return {
    text: `Lịch lớp ngày ${fmtDate(d)}:\n` + list.map((c) => `• ${fmtTime(c.startAt)} ${c.classType.name}, HLV ${c.trainer.fullName}, ${c.room}, đã đặt ${c._count.bookings}/${c.capacity}`).join("\n"),
  };
}

export async function ptSchedule(a: Asker, day: Date): Promise<ToolResult> {
  if (!["ADMIN", "RECEPTIONIST", "TRAINER"].includes(a.role)) return deny("lịch PT");
  const d = startOfDay(day);
  const list = await db.ptSession.findMany({
    where: {
      startAt: { gte: d, lt: addDays(d, 1) },
      status: "SCHEDULED",
      trainerId: a.role === "TRAINER" ? (a.employeeId ?? -1) : undefined,
    },
    include: { member: true, trainer: true },
    orderBy: { startAt: "asc" },
  });
  const who = a.role === "TRAINER" ? "của bạn " : "";
  if (list.length === 0) return { text: `Ngày ${fmtDate(d)} không có buổi PT nào ${who}đã lên lịch.` };
  return { text: `Buổi PT ${who}ngày ${fmtDate(d)}:\n` + list.map((p) => `• ${fmtTime(p.startAt)} ${p.member.fullName} với HLV ${p.trainer.fullName}`).join("\n") };
}

export async function revenue(a: Asker, period: string): Promise<ToolResult> {
  if (!FINANCE.includes(a.role)) return deny("doanh thu");
  const { from, to } = periodRange(period);
  const prev = periodRange(addMonthsPeriod(period, -1));
  const [cur, last] = await Promise.all([
    db.payment.aggregate({ where: { status: "VALID", paidAt: { gte: from, lt: to } }, _sum: { amount: true }, _count: true }),
    db.payment.aggregate({ where: { status: "VALID", paidAt: { gte: prev.from, lt: prev.to } }, _sum: { amount: true } }),
  ]);
  const c = cur._sum.amount ?? 0, l = last._sum.amount ?? 0;
  const change = l ? ` (${c >= l ? "tăng" : "giảm"} ${Math.abs(Math.round(((c - l) / l) * 1000) / 10)}% so với tháng trước)` : "";
  return { text: `Doanh thu thực thu tháng ${fmtPeriod(period)}: ${money(c)} từ ${cur._count} phiếu thu${change}.` };
}

export async function debts(a: Asker): Promise<ToolResult> {
  if (!["ADMIN", "ACCOUNTANT", "RECEPTIONIST"].includes(a.role)) return deny("công nợ");
  const list = await debtList();
  const total = list.reduce((s, d) => s + d.debt, 0);
  const top = [...list].sort((x, y) => y.debt - x.debt).slice(0, 5);
  return {
    text: `Tổng công nợ: ${money(total)} trên ${list.length} đăng ký.` + (top.length ? "\nNợ nhiều nhất:\n" + top.map((d) => `• ${d.member.fullName} (${d.member.phone}): ${money(d.debt)}, ${d.code}`).join("\n") : ""),
  };
}

export async function expiring(a: Asker): Promise<ToolResult> {
  await syncSubscriptionStatuses();
  const list = await expiringSoon();
  const mine = a.role === "SALES" ? list.filter((s) => s.saleEmployeeId === a.employeeId) : list;
  const days = await getNumber("EXPIRY_WARNING_DAYS");
  if (mine.length === 0) return { text: `Không có gói nào ${a.role === "SALES" ? "do bạn tư vấn " : ""}hết hạn trong ${days} ngày tới.` };
  return {
    text: `Gói sắp hết hạn trong ${days} ngày${a.role === "SALES" ? " (khách của bạn)" : ""}:\n` + mine.map((s) => `• ${s.member.fullName} (${s.member.phone}): ${s.package.name}, hết hạn ${fmtDate(s.endDate)}`).join("\n"),
  };
}

export async function myCommission(a: Asker, period: string): Promise<ToolResult> {
  if (!a.employeeId) return { text: "Tài khoản của bạn chưa gắn với hồ sơ nhân viên." };
  const rows = await db.commission.groupBy({ by: ["type"], where: { employeeId: a.employeeId, period }, _sum: { amount: true }, _count: true });
  const sale = rows.find((r) => r.type === "SALE"), pt = rows.find((r) => r.type === "PT");
  const total = (sale?._sum.amount ?? 0) + (pt?._sum.amount ?? 0);
  return {
    text: `Hoa hồng của ${a.fullName} tháng ${fmtPeriod(period)}: ${money(total)}` +
      `\n• Bán gói: ${money(sale?._sum.amount ?? 0)} (${sale?._count ?? 0} phiếu thu)` +
      `\n• PT: ${money(pt?._sum.amount ?? 0)} (${pt?._count ?? 0} buổi)`,
  };
}

export async function todayStats(a: Asker): Promise<ToolResult> {
  const t = today();
  const [checkins, present] = await Promise.all([
    db.checkIn.count({ where: { checkInAt: { gte: t, lt: addDays(t, 1) } } }),
    db.checkIn.count({ where: { checkInAt: { gte: t }, checkOutAt: null } }),
  ]);
  let text = `Hôm nay ${fmtDate(t)}: ${checkins} lượt check-in, ${present} hội viên đang có mặt.`;
  if (FINANCE.includes(a.role) || a.role === "RECEPTIONIST") {
    const rev = await db.payment.aggregate({ where: { status: "VALID", paidAt: { gte: t, lt: addDays(t, 1) } }, _sum: { amount: true } });
    text += ` Thu trong ngày: ${money(rev._sum.amount ?? 0)}.`;
  }
  return { text };
}

const HOW_TO: Record<string, string> = {
  checkin: "Check-in: vào mục Check-in, nhập mã hội viên (HV0001) hoặc số điện thoại rồi bấm Check-in. Hệ thống tự kiểm tra gói còn hiệu lực, cảnh báo nếu còn nợ hoặc sắp hết hạn.",
  dangky: "Đăng ký gói: mục Đăng ký gói → Đăng ký mới, chọn hội viên, gói, ngày bắt đầu, giảm giá (tối đa theo tham số), nhân viên tư vấn và số tiền thu ngay.",
  thutien: "Thu tiền: mở chi tiết đăng ký (hoặc mục Công nợ → Thu tiền), nhập số tiền không vượt công nợ, chọn phương thức. Có thể in phiếu thu khổ A5.",
  huyphieu: "Hủy phiếu thu: chỉ Kế toán/Quản lý, ở chi tiết đăng ký bấm Hủy phiếu và nhập lý do. Phiếu không bị xóa mà chuyển trạng thái Đã hủy; không hủy được nếu kỳ lương chứa hoa hồng của phiếu đã duyệt.",
  baoluu: "Bảo lưu: ở chi tiết đăng ký chọn Bảo lưu, nhập ngày bắt đầu, số ngày và lý do. Ngày hết hạn tự lùi thêm số ngày bảo lưu; trong thời gian bảo lưu hội viên không check-in được. Quay lại sớm thì bấm Kết thúc bảo lưu.",
  luong: "Lương: Kế toán vào Bảng lương, chọn kỳ và bấm Tính lương; Quản lý duyệt. Thực lĩnh = lương theo ngày công (tối đa ngày công chuẩn) + phụ cấp + hoa hồng + thưởng chuyên cần. Đi muộn không bị trừ lương mà giảm thưởng chuyên cần.",
};

export function howTo(topic: keyof typeof HOW_TO | string): ToolResult {
  return { text: HOW_TO[topic] ?? Object.values(HOW_TO).join("\n\n") };
}
export const HOW_TO_TOPICS = Object.keys(HOW_TO);

export { periodOf };
