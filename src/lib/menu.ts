import type { Role } from "./constants";

/** `count`: số việc đang chờ, hiện cạnh tên mục. */
export type NavItem = { href: string; label: string; icon: string; count?: number };
export type NavGroup = { title: string; items: NavItem[] };

/** Mọi mục của khu nhân viên. Vai nào thấy mục nào, theo thứ tự nào: ROLE_MENU bên dưới. */
export const MENU: NavItem[] = [
  { href: "/dashboard", label: "Việc hôm nay", icon: "layout-dashboard" },
  { href: "/checkin", label: "Check-in", icon: "user-check" },
  { href: "/duyet-dang-ky", label: "Đăng ký trực tuyến", icon: "id-card" },
  { href: "/khach-tiem-nang", label: "Khách tiềm năng", icon: "phone" },
  { href: "/members", label: "Hội viên", icon: "users" },
  { href: "/subscriptions", label: "Đăng ký gói", icon: "clipboard-list" },
  { href: "/packages", label: "Gói tập", icon: "ticket" },
  { href: "/classes", label: "Lịch lớp", icon: "calendar-days" },
  { href: "/pt", label: "Lịch PT", icon: "dumbbell" },
  { href: "/yeu-cau-lich", label: "Yêu cầu lịch tập", icon: "message-circle" },
  { href: "/tin-hoi-vien", label: "Tin hội viên", icon: "mail" },
  { href: "/day-thay", label: "Dạy thay", icon: "repeat" },
  { href: "/payments", label: "Phiếu thu", icon: "banknote" },
  { href: "/debts", label: "Công nợ", icon: "wallet" },
  { href: "/reports", label: "Báo cáo", icon: "chart-column" },
  { href: "/danh-gia", label: "Đánh giá", icon: "star" },
  { href: "/employees", label: "Nhân viên", icon: "id-card" },
  { href: "/attendance", label: "Chấm công", icon: "clock" },
  { href: "/commissions", label: "Hoa hồng", icon: "percent" },
  { href: "/payroll", label: "Bảng lương", icon: "calculator" },
  { href: "/settings", label: "Tham số", icon: "settings" },
  { href: "/audit", label: "Nhật ký thao tác", icon: "history" },
];

/**
 * Menu của từng vai: việc làm hằng giờ ở trên cùng, việc thỉnh thoảng mới dùng ở dưới.
 * Đây chỉ là cách sắp xếp; quyền nằm ở permissions.ts. tests/unit/dinh-huong.test.mts bắt hai bên phải khớp nhau.
 */
const ROLE_MENU: Record<Role, [title: string, hrefs: string[]][]> = {
  ADMIN: [
    ["Việc chính", ["/dashboard", "/reports", "/members", "/subscriptions", "/checkin"]],
    ["Chờ trả lời", ["/duyet-dang-ky", "/yeu-cau-lich", "/tin-hoi-vien", "/khach-tiem-nang"]],
    ["Lịch tập", ["/classes", "/pt", "/day-thay", "/danh-gia"]],
    ["Tiền và lương", ["/payments", "/debts", "/attendance", "/commissions", "/payroll"]],
    ["Thiết lập", ["/packages", "/employees", "/settings", "/audit"]],
  ],
  RECEPTIONIST: [
    ["Việc chính", ["/dashboard", "/checkin", "/members", "/subscriptions", "/payments"]],
    ["Chờ trả lời", ["/duyet-dang-ky", "/yeu-cau-lich", "/tin-hoi-vien", "/khach-tiem-nang"]],
    ["Lịch tập", ["/classes", "/pt", "/day-thay"]],
    ["Tra cứu", ["/debts", "/packages"]],
  ],
  TRAINER: [
    ["Việc chính", ["/dashboard", "/pt", "/classes", "/danh-gia"]],
    ["Thu nhập của tôi", ["/commissions", "/payroll"]],
    ["Tra cứu", ["/members", "/subscriptions", "/packages"]],
  ],
  ACCOUNTANT: [
    ["Việc chính", ["/dashboard", "/payments", "/debts", "/attendance", "/payroll"]],
    ["Báo cáo", ["/reports", "/commissions"]],
    ["Tra cứu", ["/members", "/subscriptions", "/packages", "/employees", "/settings"]],
  ],
  SALES: [
    ["Việc chính", ["/dashboard", "/khach-tiem-nang", "/members", "/subscriptions", "/packages"]],
    ["Thu nhập của tôi", ["/commissions", "/payroll"]],
  ],
};

export function menuOf(role: Role, counts: Record<string, number> = {}): NavGroup[] {
  return ROLE_MENU[role].map(([title, hrefs]) => ({
    title,
    items: hrefs.map((href) => ({ ...MENU.find((m) => m.href === href)!, count: counts[href] })),
  }));
}

/** Tên các trang con nằm trong một mục. Khóa là khuôn route, `*` thay cho mã trên URL. */
const SUB_PAGES: Record<string, string> = {
  "/members/new": "Thêm hội viên",
  "/members/*": "Hồ sơ hội viên",
  "/members/*/edit": "Sửa hồ sơ",
  "/khach-tiem-nang/new": "Thêm khách tiềm năng",
  "/khach-tiem-nang/*": "Chi tiết khách",
  "/subscriptions/new": "Đăng ký gói mới",
  "/subscriptions/*": "Chi tiết đăng ký",
  "/payments/new": "Lập phiếu thu",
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
