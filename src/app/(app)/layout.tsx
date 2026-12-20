import { requireSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/constants";
import { getSetting } from "@/lib/settings";
import { Nav, type NavItem } from "@/components/nav";
import { logoutAction } from "../login/actions";

const MENU: NavItem[] = [
  { href: "/dashboard", label: "Tổng quan", icon: "📊", group: "Chung" },
  { href: "/checkin", label: "Check-in", icon: "✅", group: "Lễ tân" },
  { href: "/members", label: "Hội viên", icon: "👥", group: "Lễ tân" },
  { href: "/subscriptions", label: "Đăng ký gói", icon: "📝", group: "Lễ tân" },
  { href: "/packages", label: "Gói tập", icon: "🎫", group: "Lễ tân" },
  { href: "/classes", label: "Lịch lớp", icon: "🗓️", group: "Lịch tập" },
  { href: "/pt", label: "Lịch PT", icon: "💪", group: "Lịch tập" },
  { href: "/payments", label: "Phiếu thu", icon: "💵", group: "Tài chính" },
  { href: "/debts", label: "Công nợ", icon: "📌", group: "Tài chính" },
  { href: "/reports", label: "Báo cáo", icon: "📈", group: "Tài chính" },
  { href: "/employees", label: "Nhân viên", icon: "🧑‍💼", group: "Nhân sự" },
  { href: "/attendance", label: "Chấm công", icon: "⏱️", group: "Nhân sự" },
  { href: "/commissions", label: "Hoa hồng", icon: "🎯", group: "Nhân sự" },
  { href: "/payroll", label: "Bảng lương", icon: "🧾", group: "Nhân sự" },
  { href: "/settings", label: "Tham số", icon: "⚙️", group: "Hệ thống" },
];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  const items = MENU.filter((m) => canAccess(session.role, m.href));
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col bg-slate-800 p-3 text-white">
        <div className="mb-4 px-3">
          <div className="text-lg font-semibold">🏋️ {gymName}</div>
          <div className="text-xs text-slate-400">GymApp</div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <Nav items={items} />
        </div>
        <div className="border-t border-slate-700 px-3 pt-3 text-sm">
          <div className="font-medium">{session.fullName}</div>
          <div className="text-xs text-slate-400">{ROLE_LABEL[session.role]}</div>
          <form action={logoutAction}>
            <button className="mt-2 text-xs text-slate-300 hover:text-white">Đăng xuất →</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-6">{children}</main>
    </div>
  );
}
