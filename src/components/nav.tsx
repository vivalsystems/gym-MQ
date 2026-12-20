"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; icon: string; group: string };

export function Nav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <nav className="space-y-4">
      {groups.map((g) => (
        <div key={g}>
          <div className="px-3 pb-1 text-xs uppercase tracking-wide text-slate-400">{g}</div>
          {items
            .filter((i) => i.group === g)
            .map((i) => {
              const active = pathname === i.href || pathname.startsWith(i.href + "/");
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${
                    active ? "bg-blue-600 text-white" : "text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <span className="w-5 text-center">{i.icon}</span>
                  {i.label}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}
