import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import { db } from "@/lib/db";
import { periodOf, today } from "@/lib/dates";
import { fmtDate, fmtPeriod, fmtTime, money } from "@/lib/format";
import { dashboardStats, revenueByMonth } from "@/lib/services/report";
import { syncSubscriptionStatuses } from "@/lib/services/subscription";
import { agenda, todayTasks, type TodayTask } from "@/lib/services/today";
import type { SessionPayload } from "@/lib/session";
import { RevenueChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Card, LinkButton, PageHeader, Stat, Table, td } from "@/components/ui";

export const metadata: Metadata = { title: "Việc hôm nay" };

/** SC02: mỗi vai mở app là thấy việc đang chờ mình. Quản lý và Kế toán có thêm số liệu ở dưới. */
export default async function TodayPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireSession();
  const { denied } = await searchParams;
  await syncSubscriptionStatuses();
  const tasks = await todayTasks(session);
  const open = tasks.filter((t) => t.count > 0);
  const done = tasks.filter((t) => t.count === 0);
  return (
    <div>
      {denied && <div className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">Bạn không có quyền truy cập chức năng vừa chọn.</div>}
      <PageHeader title="Việc hôm nay" subtitle={`${session.fullName}, ${ROLE_LABEL[session.role]} · ${fmtDate(today())}`} actions={session.role === "SALES" && <LinkButton href="/khach-tiem-nang/new"><Icon name="plus" />Thêm khách tiềm năng</LinkButton>} />
      {session.role === "RECEPTIONIST" && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Shortcut href="/checkin" icon="user-check" label="Check-in" />
          <Shortcut href="/members/new" icon="plus" label="Thêm hội viên" />
          <Shortcut href="/subscriptions/new" icon="clipboard-list" label="Đăng ký gói" />
          <Shortcut href="/debts" icon="banknote" label="Thu tiền nợ" />
        </div>
      )}
      {open.length === 0 && <Card><p className="text-sm text-slate-600">Không có việc nào đang chờ bạn.</p></Card>}
      <div className="grid items-start gap-4 lg:grid-cols-2">{open.map((t) => <TaskCard key={t.key} task={t} />)}</div>
      {done.length > 0 && open.length > 0 && (
        <p className="mt-3 text-sm text-slate-500">Không còn: {done.map((t) => t.title.replace(/, tổng .*$/, "").replace(/^./, (c) => c.toLowerCase())).join("; ")}.</p>
      )}
      <RoleSection session={session} />
    </div>
  );
}

function Shortcut({ href, icon, label }: { href: string; icon: string; label: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 text-sm font-medium text-white shadow-sm hover:bg-brand-700">
      <Icon name={icon} className="h-5 w-5 shrink-0" />{label}
    </Link>
  );
}

const SHOW = 4;

function TaskCard({ task }: { task: TodayTask }) {
  const rows = (items: TodayTask["items"]) => (
    <ul className="divide-y divide-slate-100">
      {items.map((i) => {
        const body = <><span className={`block font-medium ${i.href ? "text-brand-700" : "text-slate-800"}`}>{i.label}</span><span className="block text-slate-500">{i.sub}</span></>;
        return <li key={i.key} className="text-sm">{i.href ? <Link href={i.href} className="block py-2 hover:bg-slate-50">{body}</Link> : <div className="py-2">{body}</div>}</li>;
      })}
    </ul>
  );
  const rest = task.items.slice(SHOW);
  return (
    <section data-testid={`viec-${task.key}`} className="rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
        <span className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 px-2 text-base font-semibold text-amber-800 tabular-nums">{task.count}</span>
        <div className="min-w-0 flex-1 basis-3/4 sm:basis-0">
          <h2 className="font-semibold text-slate-900">{task.title}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{task.hint}</p>
        </div>
        {task.action && <div className="ml-12 shrink-0 sm:ml-0"><LinkButton href={task.action.href} variant="secondary">{task.action.label}</LinkButton></div>}
      </div>
      {task.items.length > 0 && <div className="mt-3 border-t border-slate-100 pt-1">{rows(task.items.slice(0, SHOW))}</div>}
      {rest.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-medium text-brand-700">Xem thêm {rest.length}{task.count > task.items.length ? ` (còn ${task.count - task.items.length} việc nữa ở trang danh sách)` : ""}</summary>
          {rows(rest)}
        </details>
      )}
    </section>
  );
}

async function RoleSection({ session }: { session: SessionPayload }) {
  if (session.role === "RECEPTIONIST") return <Agenda title="Lịch còn lại hôm nay" rows={(await agenda(today(), 1)).filter(notOver)} showTrainer />;
  if (session.role === "TRAINER") return <Agenda title="Lịch dạy 7 ngày tới" rows={(await agenda(today(), 7, session.employeeId ?? -1)).filter(notOver)} showDate />;
  if (session.role === "SALES") return <SalesStats employeeId={session.employeeId ?? -1} />;
  return <GymStats />;
}
const notOver = (r: { at: Date }) => r.at.getTime() > Date.now() - 3_600_000; // buổi vừa bắt đầu vẫn hiện

function Agenda({ title, rows, showDate = false, showTrainer = false }: { title: string; rows: Awaited<ReturnType<typeof agenda>>; showDate?: boolean; showTrainer?: boolean }) {
  return (
    <Card title={title} className="mt-4">
      <Table head={[showDate ? "Thời gian" : "Giờ", "Nội dung", ...(showTrainer ? ["HLV"] : [])]} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className={`${td} whitespace-nowrap`}>{showDate && `${fmtDate(r.at)} `}{fmtTime(r.at)}</td>
            <td className={td}><Link href={r.href} className="font-medium text-brand-700 hover:underline">{r.label}</Link>{r.sub && <span className="block text-xs text-slate-500">{r.sub}</span>}</td>
            {showTrainer && <td className={td}>{r.trainer}</td>}
          </tr>
        ))}
      </Table>
    </Card>
  );
}

async function SalesStats({ employeeId }: { employeeId: number }) {
  const [comm, active] = await Promise.all([
    db.commission.aggregate({ where: { employeeId, period: periodOf(today()) }, _sum: { amount: true } }),
    db.subscription.count({ where: { saleEmployeeId: employeeId, status: { in: ["ACTIVE", "FROZEN"] } } }),
  ]);
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <Stat label="Hoa hồng tháng này" value={money(comm._sum.amount ?? 0)} tone="green" icon="percent" />
      <Stat label="Khách đang có gói" value={active} icon="users" />
    </div>
  );
}

async function GymStats() {
  const [s, rev] = await Promise.all([dashboardStats(), revenueByMonth(6)]);
  return (
    <>
      <h2 className="mt-8 mb-3 text-lg font-semibold tracking-tight text-slate-900">Tình hình phòng gym</h2>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Doanh thu thực thu tháng này" value={money(s.revenueMonth)} hint={s.assumedMonth > 0 ? `Chưa gồm ${money(s.assumedMonth)} giả định đã thu` : undefined} tone="green" icon="banknote" />
        <Stat label="Hội viên đang tập" value={s.activeMembers} hint={`${s.newMembers} hội viên mới trong tháng`} icon="users" />
        <Stat label="Lượt check-in hôm nay" value={s.checkinsToday} tone="amber" icon="user-check" />
        <Stat label="Tổng công nợ" value={money(s.totalDebt)} hint={`${s.debtCount} đăng ký còn nợ`} tone="red" icon="wallet" />
      </div>
      <Card title="Doanh thu 6 tháng gần nhất" className="mt-4">
        <RevenueChart data={rev.map((r) => ({ ...r, label: fmtPeriod(r.period) }))} />
      </Card>
    </>
  );
}
