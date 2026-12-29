import type { NavItem } from "@/components/nav";

/** Menu khu nhân viên. Mỗi vai trò chỉ thấy mục mình có quyền (permissions.ts). */
export const MENU: NavItem[] = [
  { href: "/dashboard", label: "Tổng quan", icon: "layout-dashboard", group: "Chung" },
  { href: "/checkin", label: "Check-in", icon: "user-check", group: "Lễ tân" },
  { href: "/duyet-dang-ky", label: "Đăng ký trực tuyến", icon: "id-card", group: "Lễ tân" },
  { href: "/members", label: "Hội viên", icon: "users", group: "Lễ tân" },
  { href: "/subscriptions", label: "Đăng ký gói", icon: "clipboard-list", group: "Lễ tân" },
  { href: "/packages", label: "Gói tập", icon: "ticket", group: "Lễ tân" },
  { href: "/classes", label: "Lịch lớp", icon: "calendar-days", group: "Lịch tập" },
  { href: "/pt", label: "Lịch PT", icon: "dumbbell", group: "Lịch tập" },
  { href: "/yeu-cau-lich", label: "Yêu cầu lịch tập", icon: "message-circle", group: "Lịch tập" },
  { href: "/day-thay", label: "Dạy thay", icon: "repeat", group: "Lịch tập" },
  { href: "/payments", label: "Phiếu thu", icon: "banknote", group: "Tài chính" },
  { href: "/debts", label: "Công nợ", icon: "wallet", group: "Tài chính" },
  { href: "/reports", label: "Báo cáo", icon: "chart-column", group: "Tài chính" },
  { href: "/employees", label: "Nhân viên", icon: "id-card", group: "Nhân sự" },
  { href: "/attendance", label: "Chấm công", icon: "clock", group: "Nhân sự" },
  { href: "/commissions", label: "Hoa hồng", icon: "percent", group: "Nhân sự" },
  { href: "/payroll", label: "Bảng lương", icon: "calculator", group: "Nhân sự" },
  { href: "/settings", label: "Tham số", icon: "settings", group: "Hệ thống" },
  { href: "/audit", label: "Nhật ký thao tác", icon: "history", group: "Hệ thống" },
];

/** Tên các trang con nằm trong một mục. Khóa là khuôn route, `*` thay cho mã trên URL. */
const SUB_PAGES: Record<string, string> = {
  "/members/new": "Thêm hội viên",
  "/members/*": "Hồ sơ hội viên",
  "/members/*/edit": "Sửa hồ sơ",
  "/subscriptions/new": "Đăng ký gói mới",
  "/subscriptions/*": "Chi tiết đăng ký",
  "/classes/*": "Chi tiết buổi lớp",
  "/payroll/*": "Chi tiết kỳ lương",
  "/reports/giu-chan": "Giữ chân hội viên",
  "/reports/doanh-thu-chua-thuc-hien": "Doanh thu chưa thực hiện",
};

export type Crumb = { href: string; label: string };

/**
 * Đường dẫn vị trí của một địa chỉ, từ mục trong menu tới trang đang mở.
 * Ví dụ /members/92/edit: Hội viên, Hồ sơ hội viên, Sửa hồ sơ. Phần tử kế cuối là nơi nút quay lại dẫn về.
 */
export function crumbsOf(pathname: string): Crumb[] {
  const parts = pathname.split("/").filter(Boolean);
  const section = MENU.find((m) => m.href === `/${parts[0]}`);
  if (!section) return [];
  const crumbs: Crumb[] = [{ href: section.href, label: section.label }];
  let pattern = section.href;
  for (let i = 1; i < parts.length; i++) {
    const exact = `${pattern}/${parts[i]}`;
    pattern = exact in SUB_PAGES ? exact : `${pattern}/*`;
    const label = SUB_PAGES[pattern];
    if (label) crumbs.push({ href: `/${parts.slice(0, i + 1).join("/")}`, label });
  }
  return crumbs;
}
