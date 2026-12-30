import type { Role } from "./constants";

// Ma trận phân quyền theo tiền tố route (GYM-TK-04 mục 4).
// Dùng chung cho proxy.ts (chặn điều hướng) và menu (ẩn mục không có quyền).
export const ROUTE_ROLES: { prefix: string; roles: Role[] }[] = [
  { prefix: "/dashboard", roles: ["ADMIN", "RECEPTIONIST", "TRAINER", "ACCOUNTANT", "SALES"] },
  { prefix: "/checkin", roles: ["ADMIN", "RECEPTIONIST"] },
  { prefix: "/members", roles: ["ADMIN", "RECEPTIONIST", "TRAINER", "ACCOUNTANT", "SALES"] },
  { prefix: "/packages", roles: ["ADMIN", "RECEPTIONIST", "TRAINER", "ACCOUNTANT", "SALES"] },
  { prefix: "/subscriptions", roles: ["ADMIN", "RECEPTIONIST", "TRAINER", "ACCOUNTANT", "SALES"] },
  { prefix: "/payments", roles: ["ADMIN", "RECEPTIONIST", "ACCOUNTANT"] },
  { prefix: "/debts", roles: ["ADMIN", "RECEPTIONIST", "ACCOUNTANT"] },
  { prefix: "/classes", roles: ["ADMIN", "RECEPTIONIST", "TRAINER"] },
  { prefix: "/pt", roles: ["ADMIN", "RECEPTIONIST", "TRAINER"] },
  // BR-27: HLV không tự đổi người dạy thay; Quản lý/Lễ tân điều phối
  { prefix: "/day-thay", roles: ["ADMIN", "RECEPTIONIST"] },
  // BR-34: thương lượng khung giờ PT với hội viên trên cổng
  { prefix: "/yeu-cau-lich", roles: ["ADMIN", "RECEPTIONIST"] },
  // BR-39: trả lời tin hội viên gửi trên cổng
  { prefix: "/tin-hoi-vien", roles: ["ADMIN", "RECEPTIONIST"] },
  // BR-36: duyệt đăng ký hội viên trực tuyến
  { prefix: "/duyet-dang-ky", roles: ["ADMIN", "RECEPTIONIST"] },
  // BR-40: HLV chỉ thấy điểm trung bình và nhận xét ẩn tên của mình; trang tự lọc theo vai
  { prefix: "/danh-gia", roles: ["ADMIN", "TRAINER"] },
  // BR-41: Sale chỉ thấy khách mình phụ trách (scope.ts)
  { prefix: "/khach-tiem-nang", roles: ["ADMIN", "RECEPTIONIST", "SALES"] },
  { prefix: "/employees", roles: ["ADMIN", "ACCOUNTANT"] },
  { prefix: "/attendance", roles: ["ADMIN", "ACCOUNTANT"] },
  { prefix: "/commissions", roles: ["ADMIN", "TRAINER", "ACCOUNTANT", "SALES"] },
  { prefix: "/payroll", roles: ["ADMIN", "TRAINER", "ACCOUNTANT", "SALES"] },
  { prefix: "/reports", roles: ["ADMIN", "ACCOUNTANT"] },
  { prefix: "/settings", roles: ["ADMIN", "ACCOUNTANT"] },
  { prefix: "/audit", roles: ["ADMIN"] },
];

export function canAccess(role: Role, pathname: string) {
  const rule = ROUTE_ROLES.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"));
  return rule ? rule.roles.includes(role) : true;
}

/** BR-21, BR-25: vai trò chỉ được xem phiếu lương của chính mình. Vai mới mở /payroll mà quên khai ở đây thì chỉ thấy lương của mình. */
export const isOwnPayrollOnly = (role: Role) => role !== "ADMIN" && role !== "ACCOUNTANT";

// Quyền thao tác (ghi) trong Server Action, chặt hơn quyền xem.
export const ACTION_ROLES = {
  memberWrite: ["ADMIN", "RECEPTIONIST"],
  portalAccountWrite: ["ADMIN", "RECEPTIONIST"],
  contactReply: ["ADMIN", "RECEPTIONIST"],
  registrationHandle: ["ADMIN", "RECEPTIONIST"],
  prospectWrite: ["ADMIN", "RECEPTIONIST", "SALES"],
  prospectTransfer: ["ADMIN"],
  packageWrite: ["ADMIN"],
  subscriptionWrite: ["ADMIN", "RECEPTIONIST"],
  paymentWrite: ["ADMIN", "RECEPTIONIST", "ACCOUNTANT"],
  paymentVoid: ["ADMIN", "ACCOUNTANT"],
  paymentPrint: ["ADMIN", "RECEPTIONIST", "ACCOUNTANT"],
  freezeWrite: ["ADMIN", "RECEPTIONIST"],
  checkin: ["ADMIN", "RECEPTIONIST"],
  classWrite: ["ADMIN"],
  bookingWrite: ["ADMIN", "RECEPTIONIST"],
  classAttendance: ["ADMIN", "RECEPTIONIST", "TRAINER"],
  ptSchedule: ["ADMIN", "RECEPTIONIST"],
  ptConfirm: ["ADMIN", "RECEPTIONIST", "TRAINER"],
  trainerSubstitute: ["ADMIN", "RECEPTIONIST"],
  employeeWrite: ["ADMIN"],
  attendanceWrite: ["ADMIN", "ACCOUNTANT"],
  payrollCompute: ["ADMIN", "ACCOUNTANT"],
  payrollApprove: ["ADMIN"],
  settingWrite: ["ADMIN"],
} satisfies Record<string, Role[]>;
