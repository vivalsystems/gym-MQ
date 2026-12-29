"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { crumbsOf, MENU } from "@/lib/menu";
import { Icon } from "./icons";

/** `count`: số việc đang chờ, hiện trong ngoặc sau tên mục. */
export type NavItem = { href: string; label: string; icon: string; group: string; count?: number };

function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <nav className="space-y-3">
      {groups.map((g) => (
        <div key={g}>
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g}</div>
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
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-[5px] text-sm transition-colors ${
                      active ? "bg-brand-600 font-medium text-white shadow-sm" : "text-slate-300 hover:bg-sidebar-hover hover:text-white"
                    }`}
                  >
                    <Icon name={i.icon} className={`h-[18px] w-[18px] shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
                    {i.label}{i.count ? ` (${i.count})` : ""}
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
 * Thanh vị trí: đang ở mục nào và quay lại đâu. Màn nhỏ luôn hiện; màn lớn chỉ hiện ở trang con,
 * vì ở trang chính của mục thì sidebar đã tô sáng mục đó.
 */
function LocationBar() {
  const pathname = usePathname();
  const crumbs = crumbsOf(pathname);
  if (crumbs.length === 0) return null;
  const current = crumbs[crumbs.length - 1];
  const parent = crumbs[crumbs.length - 2];
  const icon = parent ? undefined : MENU.find((m) => m.href === current.href)?.icon;
  return (
    <nav aria-label="Vị trí" className={`border-b border-slate-200 bg-surface px-2 text-sm sm:px-4 lg:px-6 ${parent ? "" : "lg:hidden"}`}>
      <div className="flex min-h-11 items-center gap-1">
        {parent ? (
          <Link href={parent.href} aria-label={`Quay lại ${parent.label}`} className="flex min-h-11 min-w-0 items-center gap-1 rounded-md px-2 font-medium text-brand-700 hover:bg-slate-50">
            <Icon name="chevron-left" className="h-5 w-5 shrink-0" />
            <span className="truncate">{parent.label}</span>
          </Link>
        ) : (
          icon && <Icon name={icon} className="mr-1 ml-2 h-[18px] w-[18px] shrink-0 text-brand-600" />
        )}
        {parent && <span aria-hidden className="text-slate-300">/</span>}
        <span aria-current="page" className={`truncate font-medium text-slate-800 ${parent ? "px-2" : ""}`}>{current.label}</span>
      </div>
    </nav>
  );
}

/**
 * Khung điều hướng: màn hình >= lg hiện sidebar cố định; màn nhỏ hiện thanh trên cùng (nút menu, tài khoản
 * đang dùng) và ngăn kéo (drawer). `brand` và `footer` do layout (server) truyền vào.
 */
export function Shell({ items, brand, footer, account, children }: {
  items: NavItem[];
  brand: React.ReactNode;
  footer: React.ReactNode;
  account: { name: string; role: string; initials: string };
  children: React.ReactNode;
}) {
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

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3 bg-sidebar px-4 py-2.5 text-white lg:hidden">
            <button type="button" onClick={() => setOpen(true)} aria-label="Mở menu" className="-ml-2 rounded-md p-2.5 hover:bg-sidebar-hover">
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">{brand}</div>
            {/* Bấm vào tài khoản thì mở ngăn kéo, cuối ngăn kéo có nút đăng xuất */}
            <button type="button" onClick={() => setOpen(true)} data-testid="tai-khoan" title={`${account.name}, ${account.role}`}
              className="flex max-w-[60%] min-w-0 items-center gap-2.5 rounded-lg bg-white/10 py-1.5 pr-3 pl-1.5 text-left hover:bg-white/15">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold">{account.initials}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium leading-tight">{account.name}</span>
                <span className="block truncate text-xs text-slate-300">{account.role}</span>
              </span>
            </button>
          </div>
          <LocationBar />
        </header>
        <main className="p-4 sm:p-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
