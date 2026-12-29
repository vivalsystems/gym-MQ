import { Icon } from "./icons";

/** Khung trang đăng nhập/kích hoạt của cổng hội viên. */
export function MemberAuthFrame({ gymName, title, subtitle, children, footer }: { gymName: string; title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Icon name="dumbbell" className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold">{gymName}</div>
            <div className="text-xs font-medium text-emerald-700">Cổng hội viên</div>
          </div>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">{subtitle}</p>
        <div className="rounded-xl border border-slate-200/80 bg-surface p-6 shadow-sm">{children}</div>
        <div className="mt-4 space-y-2 text-sm">{footer}</div>
      </div>
    </main>
  );
}
