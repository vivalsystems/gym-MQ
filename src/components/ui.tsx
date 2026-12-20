import Link from "next/link";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, className = "", actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between">
          {title && <h2 className="font-semibold text-slate-800">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone = "blue" }: { label: string; value: React.ReactNode; hint?: string; tone?: "blue" | "green" | "amber" | "red" }) {
  const tones = { blue: "border-l-blue-500", green: "border-l-green-500", amber: "border-l-amber-500", red: "border-l-red-500" };
  return (
    <div className={`rounded-lg border border-slate-200 border-l-4 bg-white p-4 shadow-sm ${tones[tone]}`}>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

const BADGE: Record<string, string> = {
  green: "bg-green-100 text-green-800",
  red: "bg-red-100 text-red-800",
  amber: "bg-amber-100 text-amber-800",
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-800",
};
const STATUS_TONE: Record<string, keyof typeof BADGE> = {
  ACTIVE: "green", VALID: "green", DONE: "green", ATTENDED: "green", PRESENT: "green", APPROVED: "green",
  EXPIRED: "slate", INACTIVE: "slate", DRAFT: "amber", LEAVE: "blue", SCHEDULED: "blue", BOOKED: "blue",
  CANCELLED: "red", VOID: "red", NO_SHOW: "red", ABSENT: "red", LATE: "amber",
};

export function Badge({ children, status, tone }: { children: React.ReactNode; status?: string; tone?: keyof typeof BADGE }) {
  const t = tone ?? (status ? STATUS_TONE[status] : undefined) ?? "slate";
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${BADGE[t]}`}>{children}</span>;
}

export function LinkButton({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  const cls =
    variant === "primary"
      ? "bg-blue-600 text-white hover:bg-blue-700"
      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <Link href={href} className={`rounded-md px-3 py-1.5 text-sm font-medium ${cls}`}>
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
  "w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

export function Table({ head, children, empty }: { head: React.ReactNode[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-500">
            {head.map((h, i) => (
              <th key={i} className="px-2 py-2 font-medium whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty && <p className="py-6 text-center text-sm text-slate-400">Không có dữ liệu</p>}
    </div>
  );
}

export const td = "px-2 py-2 align-top";
export const tdNum = "px-2 py-2 align-top text-right tabular-nums whitespace-nowrap";

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <form className="mb-4 flex flex-wrap items-end gap-3">{children}<button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50">Lọc</button></form>;
}
