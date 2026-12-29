import type { Metadata } from "next";
import { db } from "@/lib/db";
import { addMonthsPeriod, periodOf, today } from "@/lib/dates";
import { fmtPeriod, money } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, COMMISSION_TYPE_LABEL } from "@/lib/constants";
import { periodReport, revenueByMonth } from "@/lib/services/report";
import { Card, LinkButton, PageHeader, Stat, Table, td, tdNum } from "@/components/ui";
import { CountChart, RevenueChart } from "@/components/charts";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export const metadata: Metadata = { title: "Báo cáo" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const period = typeof sp.period === "string" && /^\d{4}-\d{2}$/.test(sp.period) ? sp.period : periodOf(today());
  const [r, rev, emps] = await Promise.all([periodReport(period), revenueByMonth(12), db.employee.findMany()]);
  const empName = new Map(emps.map((e) => [e.id, e.fullName]));
  return (
    <div>
      <PageHeader
        title={`Báo cáo tháng ${fmtPeriod(period)}`}
        subtitle="Doanh thu tính theo tiền thực thu (phiếu thu hợp lệ)"
        actions={<>
          <LinkButton variant="secondary" href="/reports/giu-chan">Giữ chân hội viên</LinkButton>
          <LinkButton variant="secondary" href={`/reports/doanh-thu-chua-thuc-hien?period=${period}`}>Doanh thu chưa thực hiện</LinkButton>
          <LinkButton variant="secondary" href={`/reports?period=${addMonthsPeriod(period, -1)}`}>← Tháng trước</LinkButton>
          <LinkButton variant="secondary" href={`/reports?period=${addMonthsPeriod(period, 1)}`}>Tháng sau →</LinkButton>
        </>}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Doanh thu thực thu" value={money(r.total)} hint={r.assumed.count > 0 ? `Chưa gồm ${money(r.assumed.total)} giả định đã thu (${r.assumed.count} phiếu)` : undefined} tone="green" icon="banknote" />
        <Stat label="Số phiếu thu" value={r.paymentCount} icon="clipboard-list" />
        <Stat label="Hội viên mới" value={r.newMembers} tone="amber" icon="trending-up" />
        <Stat label="Lượt check-in" value={r.checkinCount} icon="user-check" />
      </div>
      <Card title="Doanh thu 12 tháng" className="mt-4">
        <RevenueChart data={rev.map((x) => ({ ...x, label: fmtPeriod(x.period) }))} />
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Doanh thu theo gói">
          <Table head={["Gói", "Doanh thu", "Tỷ trọng"]} empty={r.byPackage.length === 0}>
            {r.byPackage.map((x) => (
              <tr key={x.name}><td className={td}>{x.name}</td><td className={tdNum}>{money(x.amount)}</td><td className={tdNum}>{r.total ? Math.round((x.amount / r.total) * 1000) / 10 : 0}%</td></tr>
            ))}
          </Table>
        </Card>
        <Card title="Doanh thu theo phương thức">
          <Table head={["Phương thức", "Doanh thu"]} empty={r.byMethod.length === 0}>
            {r.byMethod.map((x) => <tr key={x.method}><td className={td}>{PAYMENT_METHOD_LABEL[x.method]}</td><td className={tdNum}>{money(x.amount)}</td></tr>)}
          </Table>
        </Card>
        <Card title="Lượt check-in theo khung giờ">
          <CountChart data={r.byHour.map((h) => ({ label: `${h.hour}h`, count: h.count }))} xKey="label" name="Lượt check-in" />
        </Card>
        <Card title="Lượt check-in theo thứ">
          <CountChart data={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WD[d], count: r.byWeekday[d].count }))} xKey="label" name="Lượt check-in" />
        </Card>
        <Card title="Hoa hồng theo nhân viên" className="lg:col-span-2">
          <Table head={["Nhân viên", "Loại", "Số tiền"]} empty={r.commissions.length === 0}>
            {r.commissions.map((c) => (
              <tr key={`${c.employeeId}-${c.type}`}><td className={td}>{empName.get(c.employeeId)}</td><td className={td}>{COMMISSION_TYPE_LABEL[c.type]}</td><td className={tdNum}>{money(c._sum.amount ?? 0)}</td></tr>
            ))}
          </Table>
        </Card>
      </div>
    </div>
  );
}
