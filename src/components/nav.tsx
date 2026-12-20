"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

export type NavItem = { href: string; label: string; icon: string; group: string };

function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <nav className="space-y-4">
      {groups.map((g) => (
        <div key={g}>
          <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g}</div>
          <div className="space-y-0.5">
            {items
              .filter((i) => i.group === g)
              .map((i) => {
                const active = pathname === i.href || pathname.startsWith(i.href + "/");
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm transition-colors ${
                      active ? "bg-brand-600 font-medium text-white shadow-sm" : "text-slate-300 hover:bg-sidebar-hover hover:text-white"
                    }`}
                  >
                    <Icon name={i.icon} className={`h-[18px] w-[18px] shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
                    {i.label}
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/**
 * Khung điều hướng: màn hình >= lg hiện sidebar cố định; màn nhỏ hiện thanh trên cùng
 * với nút menu mở ngăn kéo (drawer). `brand` và `footer` do layout (server) truyền vào.
 */
export function Shell({ items, brand, footer, children }: { items: NavItem[]; brand: React.ReactNode; footer: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = (
    <div className="flex h-full flex-col bg-sidebar p-3 text-white">
      <div className="mb-4 px-3 pt-1">{brand}</div>
      {/* Bấm một mục menu thì đóng ngăn kéo (màn nhỏ). */}
      <div className="-mx-1 flex-1 overflow-y-auto px-1" onClick={() => setOpen(false)}>
        <NavLinks items={items} />
      </div>
      <div className="mt-3 border-t border-white/10 px-3 pt-3">{footer}</div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Sidebar màn lớn: cột nền kéo hết chiều cao trang, phần nội dung dính đầu màn hình. */}
      <aside className="hidden w-60 shrink-0 bg-sidebar lg:block">
        <div className="sticky top-0 h-screen">{panel}</div>
      </aside>

      {/* Thanh trên cùng màn nhỏ */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-sidebar px-4 py-3 text-white shadow lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Mở menu" className="rounded-md p-1.5 hover:bg-sidebar-hover">
          <Icon name="menu" className="h-5 w-5" />
        </button>
        <div className="min-w-0 truncate">{brand}</div>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-xl">
            {panel}
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng menu" className="absolute top-3 right-3 rounded-md p-1.5 text-slate-300 hover:bg-sidebar-hover hover:text-white">
              <Icon name="x" className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:px-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
