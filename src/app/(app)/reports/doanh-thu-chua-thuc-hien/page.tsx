import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { PAGE_SIZE } from "@/lib/constants";
import { addMonthsPeriod, periodOf, today } from "@/lib/dates";
import { fmtDate, fmtPeriod, money } from "@/lib/format";
import { deferredRevenueReport, reportPeriod } from "@/lib/services/doanh-thu-chua-thuc-hien";
import { Badge, Card, LinkButton, PageHeader, Pagination, Stat, Table, pageParam, td, tdNum } from "@/components/ui";
import { CashVsEarnedChart } from "@/components/deferred-chart";

/** Tiêu đề cột số: canh phải theo số bên dưới. */
const R = (label: string) => <span key={label} className="block text-right">{label}</span>;

const PATH = "/reports/doanh-thu-chua-thuc-hien";

// BR-30: doanh thu chưa thực hiện, đứng cạnh báo cáo doanh thu thực thu (BR-17)
export const metadata: Metadata = { title: "Doanh thu chưa thực hiện" };

export default async function DeferredRevenuePage({ searchParams }: PageProps<"/reports/doanh-thu-chua-thuc-hien">) {
  await requireRole(["ADMIN", "ACCOUNTANT"]);
  const sp = await searchParams;
  const period = reportPeriod(sp.period);
  const r = await deferredRevenueReport(period);
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(r.rows.length / PAGE_SIZE)));
  const pageRows = r.rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const months = r.byMonth.filter((m) => m.cash || m.earned || m.deferred || m.receivable);
  return (
    <div>
      <PageHeader
        title={`Doanh thu chưa thực hiện tháng ${fmtPeriod(period)}`}
        subtitle={`Số liệu chốt hết ngày ${fmtDate(r.at)}. Tiền gói phân bổ theo ngày sử dụng (gói thời hạn) hoặc theo buổi đã tập (gói PT).`}
        actions={<>
          <LinkButton variant="secondary" href={`/reports?period=${period}`}>Doanh thu thực thu</LinkButton>
          <LinkButton variant="secondary" href={`${PATH}?period=${addMonthsPeriod(period, -1)}`}>← Tháng trước</LinkButton>
          {period < periodOf(today()) && <LinkButton variant="secondary" href={`${PATH}?period=${addMonthsPeriod(period, 1)}`}>Tháng sau →</LinkButton>}
        </>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Thực thu trong kỳ" value={money(r.cash)} hint="Phiếu thu hợp lệ" tone="green" icon="banknote" />
        <Stat label="Doanh thu thực hiện" value={money(r.earned)} hint="Dịch vụ đã cung cấp trong kỳ" icon="trending-up" />
        <Stat label="Chưa thực hiện cuối kỳ" value={money(r.closing.deferred)} hint="Đã thu, còn phải phục vụ" tone="amber" icon="clock" />
        <Stat label="Đã dùng, chưa thu tiền" value={money(r.closing.receivable)} hint="Dịch vụ đã dùng vượt số đã trả" tone="red" icon="wallet" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card title="Đối chiếu biến động trong kỳ" actions={<Badge tone={r.difference === 0 ? "green" : "red"}>{r.difference === 0 ? "Khớp" : `Lệch ${money(r.difference)}`}</Badge>}>
          <Table head={["Chỉ tiêu", R("Số tiền")]}>
            <tr><td className={td}>(1) Chưa thực hiện đầu kỳ</td><td className={tdNum}>{money(r.opening.deferred)}</td></tr>
            <tr><td className={td}>(2) Đã dùng, chưa thu tiền đầu kỳ</td><td className={tdNum}>{money(r.opening.receivable)}</td></tr>
            <tr><td className={td}>(3) Thực thu trong kỳ</td><td className={tdNum}>{money(r.cash)}</td></tr>
            <tr>
              <td className={td}>(4) Doanh thu thực hiện trong kỳ<div className="text-xs text-slate-500">Trong đó buổi PT hết hạn không dùng: {money(r.lapsed)}</div></td>
              <td className={tdNum}>{money(r.earned)}</td>
            </tr>
            <tr><td className={td}>(5) Đã dùng, chưa thu tiền cuối kỳ</td><td className={tdNum}>{money(r.closing.receivable)}</td></tr>
            <tr className="bg-slate-50 font-semibold"><td className={td}>(6) Chưa thực hiện cuối kỳ = (1) − (2) + (3) − (4) + (5)</td><td className={tdNum}>{money(r.closing.deferred)}</td></tr>
          </Table>
        </Card>
        <Card title="Số dư cuối kỳ theo gói">
          <Table head={["Gói", R("Số đăng ký"), R("Chưa thực hiện"), R("Đã dùng, chưa thu")]} empty={r.byPackage.length === 0}>
            {r.byPackage.map((x) => (
              <tr key={x.name}><td className={td}>{x.name}</td><td className={tdNum}>{x.count}</td><td className={tdNum}>{money(x.deferred)}</td><td className={tdNum}>{money(x.receivable)}</td></tr>
            ))}
          </Table>
        </Card>
      </div>
      <Card title="Thực thu và doanh thu thực hiện theo tháng" className="mt-4">
        <CashVsEarnedChart data={months.map((m) => ({ label: fmtPeriod(m.period), cash: m.cash, earned: m.earned }))} />
        <div className="mt-4">
          <Table head={["Tháng", R("Thực thu"), R("Doanh thu thực hiện"), R("Chưa thực hiện cuối tháng"), R("Đã dùng, chưa thu cuối tháng")]} empty={months.length === 0}>
            {months.map((m) => (
              <tr key={m.period}><td className={td}>{fmtPeriod(m.period)}</td><td className={tdNum}>{money(m.cash)}</td><td className={tdNum}>{money(m.earned)}</td><td className={tdNum}>{money(m.deferred)}</td><td className={tdNum}>{money(m.receivable)}</td></tr>
            ))}
          </Table>
        </div>
      </Card>
      <Card title="Chi tiết theo đăng ký" className="mt-4">
        <Table dense head={["Đăng ký", "Hội viên", "Gói", R("Đã dùng"), R("Thành tiền"), R("Đã thu"), R("Đã thực hiện"), R("Chưa thực hiện"), R("Đã dùng, chưa thu")]} empty={r.rows.length === 0}>
          {pageRows.map((s) => (
            <tr key={s.id}>
              <td className={`${td} whitespace-nowrap`}><Link href={`/subscriptions/${s.id}`} className="font-medium text-brand-700 hover:underline">{s.code}</Link></td>
              <td className={td}><Link href={`/members/${s.memberId}`} className="text-brand-700 hover:underline">{s.member.fullName}</Link></td>
              <td className={`${td} whitespace-nowrap`}>{s.packageName}</td>
              <td className={tdNum}>{s.used}/{s.total} {s.packageType === "PT" ? "buổi" : "ngày"}</td>
              <td className={tdNum}>{money(s.finalAmount)}</td>
              <td className={tdNum}>{money(s.paid)}</td>
              <td className={tdNum}>{money(s.earned)}</td>
              <td className={`${tdNum} font-medium`}>{money(s.deferred)}</td>
              <td className={tdNum}>{money(s.receivable)}</td>
            </tr>
          ))}
        </Table>
        <Pagination total={r.rows.length} page={page} pageSize={PAGE_SIZE} basePath={PATH} params={{ ...sp, period }} />
      </Card>
      <p className="mt-4 text-xs text-slate-500">
        Báo cáo quản trị nội bộ, không phải sổ kế toán hay báo cáo tài chính. Phiếu thu đã hủy bị loại khỏi mọi kỳ, nên số của tháng cũ có thể thay đổi sau khi hủy phiếu.
      </p>
    </div>
  );
}
