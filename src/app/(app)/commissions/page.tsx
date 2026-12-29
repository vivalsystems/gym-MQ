import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { addMonthsPeriod, periodOf, today } from "@/lib/dates";
import { fmtDateTime, fmtPeriod, money, pct } from "@/lib/format";
import { COMMISSION_TYPE_LABEL } from "@/lib/constants";
import { Card, LinkButton, PageHeader, Table, td, tdNum } from "@/components/ui";

export const metadata: Metadata = { title: "Hoa hồng" };

export default async function CommissionsPage({ searchParams }: PageProps<"/commissions">) {
  const session = await requireSession();
  const sp = await searchParams;
  const period = typeof sp.period === "string" && /^\d{4}-\d{2}$/.test(sp.period) ? sp.period : periodOf(today());
  const onlyMine = session.role === "TRAINER" || session.role === "SALES";
  const list = await db.commission.findMany({
    where: { period, employeeId: onlyMine ? (session.employeeId ?? -1) : undefined },
    include: { employee: true, payment: { include: { member: true } }, ptSession: { include: { member: true } } },
    orderBy: { createdAt: "desc" },
  });
  const byEmp = new Map<number, { name: string; sale: number; pt: number; n: number }>();
  for (const c of list) {
    const r = byEmp.get(c.employeeId) ?? { name: c.employee.fullName, sale: 0, pt: 0, n: 0 };
    if (c.type === "SALE") r.sale += c.amount; else r.pt += c.amount;
    r.n++;
    byEmp.set(c.employeeId, r);
  }
  const total = list.reduce((s, c) => s + c.amount, 0);
  return (
    <div>
      <PageHeader
        title={`Hoa hồng kỳ ${fmtPeriod(period)}`}
        subtitle={`Tổng ${money(total)}. Sale: % trên tiền thực thu từng phiếu. PT: % trên đơn giá buổi hoàn thành. Tỷ lệ lấy theo ngày phát sinh.`}
        actions={<>
          <LinkButton variant="secondary" href={`/commissions?period=${addMonthsPeriod(period, -1)}`}>← Kỳ trước</LinkButton>
          <LinkButton variant="secondary" href={`/commissions?period=${addMonthsPeriod(period, 1)}`}>Kỳ sau →</LinkButton>
        </>}
      />
      <Card title="Tổng hợp theo nhân viên">
        <Table head={["Nhân viên", "Số khoản", "HH bán gói", "HH PT", "Tổng"]} empty={byEmp.size === 0}>
          {[...byEmp.values()].sort((a, b) => b.sale + b.pt - a.sale - a.pt).map((r) => (
            <tr key={r.name}><td className={td}>{r.name}</td><td className={tdNum}>{r.n}</td><td className={tdNum}>{money(r.sale)}</td><td className={tdNum}>{money(r.pt)}</td><td className={`${tdNum} font-semibold`}>{money(r.sale + r.pt)}</td></tr>
          ))}
        </Table>
      </Card>
      <Card title="Chi tiết" className="mt-4">
        <Table head={["Thời điểm", "Nhân viên", "Loại", "Nguồn", "Cơ sở tính", "Tỷ lệ", "Hoa hồng"]} empty={list.length === 0}>
          {list.map((c) => (
            <tr key={c.id}>
              <td className={td}>{fmtDateTime(c.payment?.paidAt ?? c.ptSession?.startAt ?? c.createdAt)}</td>
              <td className={td}>{c.employee.fullName}</td>
              <td className={td}>{COMMISSION_TYPE_LABEL[c.type]}</td>
              <td className={td}>{c.payment ? `Phiếu thu ${c.payment.code} – ${c.payment.member.fullName}` : `Buổi PT – ${c.ptSession?.member.fullName}`}</td>
              <td className={tdNum}>{money(c.baseAmount)}</td>
              <td className={tdNum}>{pct(c.rate)}</td>
              <td className={tdNum}>{money(c.amount)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
