import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { dashboardStats, revenueByMonth } from "@/lib/services/report";
import { money, fmtDate, fmtTime, fmtPeriod } from "@/lib/format";
import { addDays, diffDays, periodOf, today } from "@/lib/dates";
import { canAccess } from "@/lib/permissions";
import { pendingRegistrationCount } from "@/lib/services/registration";
import { getNumber } from "@/lib/settings";
import { paidMap } from "@/lib/services/subscription";
import { db } from "@/lib/db";
import { Card, PageHeader, Stat, Table, td } from "@/components/ui";
import { RevenueChart } from "@/components/charts";

export const metadata: Metadata = { title: "Tổng quan" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireSession();
  const { denied } = await searchParams;
  const deniedBanner = denied && (
    <div className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">Bạn không có quyền truy cập chức năng vừa chọn.</div>
  );

  if (session.role === "TRAINER") {
    const t = today();
    const tomorrow = new Date(t.getTime() + 7 * 86400_000);
    const [pts, classes] = await Promise.all([
      db.ptSession.findMany({
        where: { trainerId: session.employeeId ?? -1, startAt: { gte: t, lt: tomorrow }, status: "SCHEDULED" },
        include: { member: true },
        orderBy: { startAt: "asc" },
      }),
      db.classSession.findMany({
        where: { trainerId: session.employeeId ?? -1, startAt: { gte: t, lt: tomorrow }, status: "SCHEDULED" },
        include: { classType: true, _count: { select: { bookings: true } } },
        orderBy: { startAt: "asc" },
      }),
    ]);
    return (
      <div>
        {deniedBanner}
        <PageHeader title={`Xin chào, ${session.fullName}`} subtitle="Lịch dạy 7 ngày tới" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Buổi PT sắp tới">
            <Table head={["Thời gian", "Hội viên"]} empty={pts.length === 0}>
              {pts.map((p) => (
                <tr key={p.id}><td className={td}>{fmtDate(p.startAt)} {fmtTime(p.startAt)}</td><td className={td}>{p.member.fullName}</td></tr>
              ))}
            </Table>
          </Card>
          <Card title="Lớp nhóm sắp tới">
            <Table head={["Thời gian", "Lớp", "Đặt chỗ"]} empty={classes.length === 0}>
              {classes.map((c) => (
                <tr key={c.id}><td className={td}>{fmtDate(c.startAt)} {fmtTime(c.startAt)}</td><td className={td}>{c.classType.name}</td><td className={td}>{c._count.bookings}/{c.capacity}</td></tr>
              ))}
            </Table>
          </Card>
        </div>
      </div>
    );
  }

  if (session.role === "SALES") {
    const t = today();
    const me = session.employeeId ?? -1;
    const warnDays = await getNumber("EXPIRY_WARNING_DAYS");
    const period = periodOf(t);
    const [comm, active, expiring, mine] = await Promise.all([
      db.commission.aggregate({ where: { employeeId: me, period }, _sum: { amount: true } }),
      db.subscription.count({ where: { saleEmployeeId: me, status: { in: ["ACTIVE", "FROZEN"] } } }),
      db.subscription.findMany({
        where: { saleEmployeeId: me, status: "ACTIVE", endDate: { gte: t, lte: addDays(t, warnDays) } },
        include: { member: true, package: true },
        orderBy: { endDate: "asc" },
      }),
      db.subscription.findMany({ where: { saleEmployeeId: me, status: { not: "CANCELLED" } }, include: { member: true } }),
    ]);
    const paid = await paidMap(mine.map((x) => x.id));
    const debts = mine.map((x) => ({ ...x, debt: x.finalAmount - (paid.get(x.id) ?? 0) })).filter((x) => x.debt > 0);
    return (
      <div>
        {deniedBanner}
        <PageHeader title={`Xin chào, ${session.fullName}`} subtitle={`Khách hàng và hoa hồng của bạn, tháng ${fmtPeriod(period)}`} />
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <Stat label="Hoa hồng tháng này" value={money(comm._sum.amount ?? 0)} tone="green" icon="percent" />
          <Stat label="Khách đang có gói" value={active} icon="users" />
          <Stat label={`Sắp hết hạn (${warnDays} ngày)`} value={expiring.length} tone="amber" icon="alert-triangle" hint="Gọi nhắc gia hạn" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Khách sắp hết hạn cần gọi">
            <Table head={["Hội viên", "Điện thoại", "Gói", "Hết hạn"]} empty={expiring.length === 0}>
              {expiring.map((x) => (
                <tr key={x.id}>
                  <td className={td}><Link href={`/subscriptions/${x.id}`} className="text-brand-700 hover:underline">{x.member.fullName}</Link></td>
                  <td className={td}>{x.member.phone}</td><td className={td}>{x.packageName}</td>
                  <td className={td}>{fmtDate(x.endDate)} (còn {diffDays(t, x.endDate)} ngày)</td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Khách của bạn còn nợ">
            <Table head={["Hội viên", "Mã đăng ký", "Còn nợ"]} empty={debts.length === 0}>
              {debts.map((x) => (
                <tr key={x.id}>
                  <td className={td}>{x.member.fullName}</td>
                  <td className={td}><Link href={`/subscriptions/${x.id}`} className="text-brand-700 hover:underline">{x.code}</Link></td>
                  <td className={`${td} text-right text-rose-600`}>{money(x.debt)}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>
      </div>
    );
  }

  const [s, rev, waiting] = await Promise.all([
    dashboardStats(),
    revenueByMonth(6),
    canAccess(session.role, "/duyet-dang-ky") ? pendingRegistrationCount() : 0,
  ]);
  const t = today();
  return (
    <div>
      {deniedBanner}
      <PageHeader title="Tổng quan" subtitle={`Hôm nay ${fmtDate(t)}`} />
      {waiting > 0 && (
        <Link href="/duyet-dang-ky" className="mb-4 block rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-800 hover:bg-amber-100">
          Có {waiting} đăng ký hội viên trực tuyến chờ gọi xác nhận. Mở danh sách
        </Link>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Doanh thu thực thu tháng này" value={money(s.revenueMonth)} hint={s.assumedMonth > 0 ? `Chưa gồm ${money(s.assumedMonth)} giả định đã thu` : undefined} tone="green" icon="banknote" />
        <Stat label="Hội viên đang tập" value={s.activeMembers} hint={`${s.newMembers} hội viên mới trong tháng`} icon="users" />
        <Stat label="Lượt check-in hôm nay" value={s.checkinsToday} tone="amber" icon="user-check" />
        <Stat label="Tổng công nợ" value={money(s.totalDebt)} hint={`${s.debtCount} đăng ký còn nợ`} tone="red" icon="wallet" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Doanh thu 6 tháng gần nhất" className="lg:col-span-2">
          <RevenueChart data={rev.map((r) => ({ ...r, label: fmtPeriod(r.period) }))} />
        </Card>
        <Card title="Check-in gần nhất">
          <Table head={["Giờ", "Hội viên"]} empty={s.recentCheckins.length === 0}>
            {s.recentCheckins.map((c) => (
              <tr key={c.id}>
                <td className={td}>{fmtTime(c.checkInAt)}</td>
                <td className={td}><Link className="text-blue-700 hover:underline" href={`/members/${c.memberId}`}>{c.member.fullName}</Link></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
      <Card title={`Gói sắp hết hạn (${s.expiring.length})`} className="mt-4">
        <Table head={["Hội viên", "Điện thoại", "Gói", "Hết hạn", "Còn lại"]} empty={s.expiring.length === 0}>
          {s.expiring.map((e) => (
            <tr key={e.id}>
              <td className={td}><Link className="text-blue-700 hover:underline" href={`/members/${e.memberId}`}>{e.member.fullName}</Link></td>
              <td className={td}>{e.member.phone}</td>
              <td className={td}>{e.packageName}</td>
              <td className={td}>{fmtDate(e.endDate)}</td>
              <td className={td}>{diffDays(t, e.endDate)} ngày</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
