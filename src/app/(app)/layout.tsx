import { requireSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/constants";
import { pendingRequestCount } from "@/lib/services/pt-request";
import { pendingRegistrationCount } from "@/lib/services/registration";
import { getSetting } from "@/lib/settings";
import { Shell, type NavItem } from "@/components/nav";
import { Icon } from "@/components/icons";
import { logoutAction } from "../login/actions";

const MENU: NavItem[] = [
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

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  const [requests, registrations] = await Promise.all([
    canAccess(session.role, "/yeu-cau-lich") ? pendingRequestCount() : 0,
    canAccess(session.role, "/duyet-dang-ky") ? pendingRegistrationCount() : 0,
  ]);
  const waiting: Record<string, number> = { "/yeu-cau-lich": requests, "/duyet-dang-ky": registrations };
  const items = MENU.filter((m) => canAccess(session.role, m.href)).map((m) =>
    waiting[m.href] ? { ...m, label: `${m.label} (${waiting[m.href]})` } : m,
  );
  const brand = (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
        <Icon name="dumbbell" className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="truncate font-semibold leading-tight">{gymName}</div>
        <div className="text-xs text-slate-400">GymApp</div>
      </div>
    </div>
  );
  const footer = (
    <div className="flex items-center gap-2.5 text-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold">
        {initials(session.fullName)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{session.fullName}</div>
        <div className="text-xs text-slate-400">{ROLE_LABEL[session.role]}</div>
      </div>
      <form action={logoutAction}>
        <button title="Đăng xuất" aria-label="Đăng xuất" className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
          <Icon name="log-out" className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
  return (
    <Shell items={items} brand={brand} footer={footer}>
      {children}
    </Shell>
  );
}

/** Chữ cái đầu của tên đệm cuối và tên (vd. "Nguyễn Văn Quang" -> "VQ"). */
function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.slice(-2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}
