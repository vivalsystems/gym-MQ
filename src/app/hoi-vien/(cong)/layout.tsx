import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { MemberNav } from "@/components/member-nav";
import { requireMemberPage } from "@/lib/member-auth";
import { getSetting } from "@/lib/settings";
import { memberLogoutAction } from "../actions";

export const metadata: Metadata = { title: "Cổng hội viên" };

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMemberPage();
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  return (
    <div className="min-h-screen bg-canvas pb-20">
      <header className="bg-sidebar text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600">
            <Icon name="dumbbell" className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold leading-tight">{m.fullName}</div>
            <div className="text-xs text-slate-400">{m.code} · {gymName}</div>
          </div>
          <form action={memberLogoutAction}>
            <button title="Đăng xuất" aria-label="Đăng xuất" className="rounded-md p-2 text-slate-400 hover:bg-white/10 hover:text-white">
              <Icon name="log-out" className="h-5 w-5" />
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-lg space-y-4 p-4">{children}</main>
      <MemberNav />
    </div>
  );
}
