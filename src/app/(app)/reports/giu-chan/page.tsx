import type { Metadata } from "next";
import Link from "next/link";
import { PAGE_SIZE } from "@/lib/constants";
import { fmtDate, fmtPeriod, num, pct } from "@/lib/format";
import { renewalReport, riskReport } from "@/lib/services/giu-chan";
import { Badge, Card, LinkButton, PageHeader, Pagination, Stat, Table, pageParam, td, tdNum } from "@/components/ui";
import { RenewalChart } from "@/components/renewal-chart";

const perWeek = (n: number) => num(Math.round(n * 10) / 10);
const rate = (r: number | null) => (r === null ? "–" : `${num(Math.round(r * 1000) / 10)}%`);

// BR-29. Quyền xem theo tiền tố /reports trong permissions.ts (Quản lý, Kế toán).
export const metadata: Metadata = { title: "Giữ chân hội viên" };

export default async function RetentionPage({ searchParams }: PageProps<"/reports/giu-chan">) {
  const sp = await searchParams;
  const [renewal, risk] = await Promise.all([renewalReport(6), riskReport()]);
  const p = risk.params;
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(risk.rows.length / PAGE_SIZE)));
  const rows = risk.rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const last = renewal.latestClosed;
  return (
    <div>
      <PageHeader
        title="Báo cáo giữ chân hội viên"
        subtitle="Tỷ lệ gia hạn gói thời hạn và hội viên có dấu hiệu nghỉ tập"
        actions={<LinkButton variant="secondary" href="/reports">← Báo cáo tháng</LinkButton>}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Tỷ lệ gia hạn" value={rate(last?.rate ?? null)} hint={last ? `Tháng ${fmtPeriod(last.period)}: ${last.renewed}/${last.due} hội viên đến hạn` : "Chưa có tháng nào đủ kết quả"} tone="green" icon="repeat" />
        <Stat label="Hội viên đang theo dõi" value={risk.tracked} hint="Gói còn hạn, không bảo lưu" icon="users" />
        <Stat label="Nguy cơ cao" value={risk.high} hint={`Nghỉ từ ${p.absentHigh} ngày`} tone="red" icon="alert-triangle" />
        <Stat label="Nguy cơ trung bình" value={risk.medium} hint={`Nghỉ từ ${p.absentMedium} ngày hoặc tần suất giảm từ ${pct(p.dropRate)}`} tone="amber" icon="clock" />
      </div>

      <Card title="Hội viên có nguy cơ nghỉ tập" className="mt-4">
        <p className="-mt-2 mb-4 text-sm text-slate-500">
          Tần suất gần đây tính trên {p.recentDays} ngày được quyền tập gần nhất, so với tối đa {p.baselineDays} ngày trước đó. Không tính ngày bảo lưu.
        </p>
        <Table head={["Hội viên", "Điện thoại", "Mức", "Lần tập cuối", "Số ngày nghỉ", "Gần đây (buổi/tuần)", "Trước đó (buổi/tuần)", "Gói", "Hết hạn"]} empty={rows.length === 0} dense>
          {rows.map((r) => (
            <tr key={r.id} data-risk={r.level}>
              <td className={td}><Link href={`/members/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.fullName}</Link><div className="text-xs text-slate-500">{r.code}</div></td>
              <td className={`${td} whitespace-nowrap`}>{r.phone}</td>
              <td className={td}><Badge tone={r.level === "HIGH" ? "red" : "amber"}>{r.level === "HIGH" ? "Cao" : "Trung bình"}</Badge></td>
              <td className={td}>{r.lastVisit ? fmtDate(r.lastVisit) : `Không có trong ${risk.span} ngày`}</td>
              <td className={tdNum}>{r.absentDays}</td>
              <td className={tdNum}>{perWeek(r.recentPerWeek)}</td>
              <td className={tdNum}>{r.baselinePerWeek === null ? "–" : perWeek(r.baselinePerWeek)}</td>
              <td className={td}>{r.packageName}</td>
              <td className={`${td} whitespace-nowrap`}>{fmtDate(r.endDate)}<div className="text-xs text-slate-500">còn {r.daysLeft} ngày</div></td>
            </tr>
          ))}
        </Table>
        <Pagination total={risk.rows.length} page={page} pageSize={PAGE_SIZE} basePath="/reports/giu-chan" params={sp} />
      </Card>

      <Card title="Kết quả gia hạn theo tháng hết hạn" className="mt-4">
        <p className="-mt-2 mb-4 text-sm text-slate-500">
          Đang chờ: chưa có gói nối tiếp nhưng gói chưa hết hạn hoặc còn trong thời gian chờ gia hạn. Tỷ lệ tạm tính sẽ tăng nếu những người này gia hạn.
        </p>
        <RenewalChart data={renewal.monthly.map((m) => ({ label: fmtPeriod(m.period), renewed: m.renewed, lost: m.lost, pending: m.pending }))} />
        <div className="mt-4">
          <Table head={["Tháng", "Đến hạn", "Đã gia hạn", "Không gia hạn", "Đang chờ", "Tỷ lệ gia hạn"]}>
            {renewal.monthly.map((m) => (
              <tr key={m.period}>
                <td className={td}>{fmtPeriod(m.period)}</td><td className={tdNum}>{m.due}</td><td className={tdNum}>{m.renewed}</td><td className={tdNum}>{m.lost}</td><td className={tdNum}>{m.pending}</td>
                <td className={tdNum}>{rate(m.rate)}{m.due > 0 && !m.closed && <span className="ml-2 text-xs text-slate-500">tạm tính</span>}</td>
              </tr>
            ))}
          </Table>
        </div>
      </Card>

      <Card title="Tỷ lệ gia hạn theo gói vừa hết hạn, 6 tháng" className="mt-4">
        <Table head={["Gói", "Đến hạn", "Đã gia hạn", "Không gia hạn", "Đang chờ", "Tỷ lệ gia hạn"]} empty={renewal.byPackage.length === 0}>
          {renewal.byPackage.map((x) => (
            <tr key={x.name}><td className={td}>{x.name}</td><td className={tdNum}>{x.due}</td><td className={tdNum}>{x.renewed}</td><td className={tdNum}>{x.lost}</td><td className={tdNum}>{x.pending}</td>
              <td className={tdNum}>{rate(x.rate)}{x.pending > 0 && <span className="ml-2 text-xs text-slate-500">tạm tính</span>}</td></tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
