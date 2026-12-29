"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

const TABS = [
  { href: "/hoi-vien", label: "Thẻ QR", icon: "qr-code" },
  { href: "/hoi-vien/lop-nhom", label: "Đặt lớp", icon: "calendar-days" },
  { href: "/hoi-vien/lich-pt", label: "Lịch PT", icon: "dumbbell" },
  { href: "/hoi-vien/goi-tap", label: "Gói của tôi", icon: "ticket" },
];

/** Thanh điều hướng dưới màn hình của cổng hội viên (thiết kế cho điện thoại trước). */
export function MemberNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Cổng hội viên" className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-surface">
      <div className="mx-auto flex max-w-lg">
        {TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-medium ${active ? "text-brand-600" : "text-slate-500 hover:text-slate-700"}`}>
              <Icon name={t.icon} className="h-5 w-5" />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
