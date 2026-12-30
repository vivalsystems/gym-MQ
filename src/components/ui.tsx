import Link from "next/link";
import { Icon } from "./icons";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, className = "", actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-slate-800">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const STAT_TONE = {
  blue: { icon: "bg-brand-50 text-brand-600", def: "users" },
  green: { icon: "bg-emerald-50 text-emerald-600", def: "banknote" },
  amber: { icon: "bg-amber-50 text-amber-600", def: "user-check" },
  red: { icon: "bg-rose-50 text-rose-600", def: "wallet" },
} as const;

export function Stat({ label, value, hint, tone = "blue", icon }: { label: string; value: React.ReactNode; hint?: string; tone?: keyof typeof STAT_TONE; icon?: string }) {
  const t = STAT_TONE[tone];
  return (
    <div className="flex items-start gap-4 rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${t.icon}`}>
        <Icon name={icon ?? t.def} className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-sm text-slate-500">{label}</div>
        <div className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>
        {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
      </div>
    </div>
  );
}

const BADGE: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/25",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
  blue: "bg-brand-50 text-brand-700 ring-brand-600/20",
};
const STATUS_TONE: Record<string, keyof typeof BADGE> = {
  ACTIVE: "green", VALID: "green", DONE: "green", ATTENDED: "green", PRESENT: "green", APPROVED: "green",
  EXPIRED: "slate", INACTIVE: "slate", FROZEN: "blue", ENDED_EARLY: "slate", DRAFT: "amber", LEAVE: "blue", SCHEDULED: "blue", BOOKED: "blue",
  CANCELLED: "red", VOID: "red", NO_SHOW: "red", ABSENT: "red", LATE: "amber",
  OPEN: "blue", AGREED: "amber", WON: "green", LOST: "slate",
  PENDING: "amber", OFFERED: "blue", ACCEPTED: "green", REJECTED: "red", WITHDRAWN: "slate", CLOSED: "slate",
};

export function Badge({ children, status, tone }: { children: React.ReactNode; status?: string; tone?: keyof typeof BADGE }) {
  const t = tone ?? (status ? STATUS_TONE[status] : undefined) ?? "slate";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${BADGE[t]}`}>{children}</span>;
}

export const btnPrimary = "bg-brand-600 text-white shadow-sm hover:bg-brand-700";
export const btnSecondary = "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50";

export function LinkButton({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  const cls = variant === "primary" ? btnPrimary : btnSecondary;
  return (
    <Link href={href} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${cls}`}>
      {children}
    </Link>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

/** `dense`: bảng nhiều cột (bảng lương…) thu hẹp lề ô và cỡ chữ để vừa một màn hình. */
export function Table({ head, children, empty, dense = false }: { head: React.ReactNode[]; children: React.ReactNode; empty?: boolean; dense?: boolean }) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className={`w-full ${dense ? "text-[13px] [&_td]:px-2 [&_th]:px-2 [&_th]:whitespace-normal [&_th]:align-bottom" : "text-sm"}`}>
        <thead>
          <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2.5 whitespace-nowrap first:pl-5 last:pr-5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&>tr:hover]:bg-slate-50/70 [&_td:first-child]:pl-5 [&_td:last-child]:pr-5">{children}</tbody>
      </table>
      {empty && <p className="py-10 text-center text-sm text-slate-400">Không có dữ liệu</p>}
    </div>
  );
}

export const td = "px-3 py-2.5 align-middle";
export const tdNum = "px-3 py-2.5 align-middle text-right tabular-nums whitespace-nowrap";

export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <form className="mb-4 flex flex-wrap items-end gap-3">
      {children}
      <button className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${btnSecondary}`}>
        <Icon name="search" className="h-4 w-4" />
        Lọc
      </button>
    </form>
  );
}

/** Phân trang bằng query string ?page=N, giữ nguyên các bộ lọc khác. Trang bắt đầu từ 1. */
export function Pagination({ total, page, pageSize, basePath, params }: { total: number; page: number; pageSize: number; basePath: string; params: Record<string, string | string[] | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (k !== "page" && typeof v === "string" && v) q.set(k, v);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  // Hiển thị tối đa 5 số trang quanh trang hiện tại.
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const nums = Array.from({ length: Math.min(5, pages) }, (_, i) => start + i);
  const base = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm";
  return (
    <nav aria-label="Phân trang" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
      <span>Hiển thị {from}–{to} / {total}</span>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Link href={href(page - 1)} className={`${base} text-slate-600 hover:bg-slate-100`} aria-label="Trang trước"><Icon name="chevron-left" /></Link>
        ) : (
          <span className={`${base} text-slate-300`}><Icon name="chevron-left" /></span>
        )}
        {nums.map((n) =>
          n === page ? (
            <span key={n} aria-current="page" className={`${base} bg-brand-600 font-medium text-white`}>{n}</span>
          ) : (
            <Link key={n} href={href(n)} className={`${base} text-slate-600 hover:bg-slate-100`}>{n}</Link>
          ),
        )}
        {page < pages ? (
          <Link href={href(page + 1)} className={`${base} text-slate-600 hover:bg-slate-100`} aria-label="Trang sau"><Icon name="chevron-right" /></Link>
        ) : (
          <span className={`${base} text-slate-300`}><Icon name="chevron-right" /></span>
        )}
      </div>
    </nav>
  );
}

/** Đọc ?page=N an toàn; trả về số trang hợp lệ (>= 1). */
export function pageParam(v: string | string[] | undefined): number {
  const n = typeof v === "string" ? parseInt(v, 10) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
}
