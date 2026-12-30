import { requireSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/constants";
import { waitingContactCount } from "@/lib/services/contact";
import { waitingProspectCount } from "@/lib/services/prospect";
import { pendingRequestCount } from "@/lib/services/pt-request";
import { pendingRegistrationCount } from "@/lib/services/registration";
import { getSetting } from "@/lib/settings";
import { menuOf } from "@/lib/menu";
import { AccountSync } from "@/components/account-sync";
import { Toaster } from "@/components/toast";
import { Shell } from "@/components/nav";
import { Icon } from "@/components/icons";
import { logoutAction } from "../login/actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  const [requests, registrations, contacts, prospects] = await Promise.all([
    canAccess(session.role, "/yeu-cau-lich") ? pendingRequestCount() : 0,
    canAccess(session.role, "/duyet-dang-ky") ? pendingRegistrationCount() : 0,
    canAccess(session.role, "/tin-hoi-vien") ? waitingContactCount() : 0,
    canAccess(session.role, "/khach-tiem-nang") ? waitingProspectCount(session) : 0,
  ]);
  const groups = menuOf(session.role, { "/yeu-cau-lich": requests, "/duyet-dang-ky": registrations, "/tin-hoi-vien": contacts, "/khach-tiem-nang": prospects });
  const brand = (
    <div className="flex items-center gap-2.5">
      <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white sm:flex">
        <Icon name="dumbbell" className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="truncate font-semibold leading-tight">{gymName}</div>
        <div className="truncate text-xs text-slate-400">Khu nhân viên</div>
      </div>
    </div>
  );
  const footer = (
    <div className="flex items-center gap-2.5 text-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold">
        {initials(session.fullName)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{session.fullName}</div>
        <div className="text-xs text-slate-400">{ROLE_LABEL[session.role]}</div>
      </div>
      <form action={logoutAction}>
        <button title="Đăng xuất" aria-label="Đăng xuất" className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
          <Icon name="log-out" className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
  return (
    <Shell groups={groups} brand={brand} footer={footer} account={{ name: session.fullName, role: ROLE_LABEL[session.role], initials: initials(session.fullName) }}>
      <AccountSync storageKey="gymapp-nhan-vien" account={`${session.userId}:${session.role}`} />
      {children}
      <Toaster />
    </Shell>
  );
}

/** Chữ cái đầu của tên đệm cuối và tên (vd. "Nguyễn Văn Quang" -> "VQ"). */
function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.slice(-2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}
