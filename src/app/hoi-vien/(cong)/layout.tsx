import type { Metadata } from "next";
import { AccountSync } from "@/components/account-sync";
import { Icon } from "@/components/icons";
import { MemberNav } from "@/components/member-nav";
import { Toaster } from "@/components/toast";
import { requireMemberPage } from "@/lib/member-auth";
import { getSetting } from "@/lib/settings";
import { memberLogoutAction } from "../actions";

export const metadata: Metadata = { title: { default: "Cổng hội viên", template: "%s · Cổng hội viên" } };

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMemberPage();
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  return (
    <div className="min-h-screen bg-canvas pb-20">
      <AccountSync storageKey="gymapp-hoi-vien" account={String(m.id)} />
      <header className="sticky top-0 z-20 bg-emerald-900 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600">
            <Icon name="dumbbell" className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold leading-tight">{m.fullName}</div>
            <div className="truncate text-xs text-emerald-100/80">Hội viên {m.code} · Cổng hội viên {gymName}</div>
          </div>
          <form action={memberLogoutAction}>
            <button title="Đăng xuất" aria-label="Đăng xuất" className="rounded-md p-2 text-emerald-100/80 hover:bg-white/10 hover:text-white">
              <Icon name="log-out" className="h-5 w-5" />
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-lg space-y-4 p-4">{children}</main>
      <Toaster className="bottom-20" />
      <MemberNav />
    </div>
  );
}
