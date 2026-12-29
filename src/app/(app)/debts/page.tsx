import type { Metadata } from "next";
import Link from "next/link";
import { debtList } from "@/lib/services/report";
import { syncSubscriptionStatuses } from "@/lib/services/subscription";
import { diffDays, today } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import { PAGE_SIZE, SUB_STATUS_LABEL } from "@/lib/constants";
import { Badge, Card, PageHeader, Pagination, Table, pageParam, td, tdNum } from "@/components/ui";

export const metadata: Metadata = { title: "Công nợ" };

export default async function DebtsPage({ searchParams }: PageProps<"/debts">) {
  const sp = await searchParams;
  await syncSubscriptionStatuses();
  const list = await debtList();
  const total = list.reduce((s, d) => s + d.debt, 0);
  const t = today();
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(list.length / PAGE_SIZE)));
  const pageRows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return (
    <div>
      <PageHeader title="Công nợ hội viên" subtitle={`${list.length} đăng ký còn nợ, tổng ${money(total)}. Công nợ = Thành tiền − Tổng phiếu thu hợp lệ. Bấm mã đăng ký để thu tiền.`} />
      <Card>
        <Table head={["Đăng ký", "Hội viên", "Điện thoại", "Gói", "Ngày bắt đầu", "Tuổi nợ", "Thành tiền", "Đã thu", "Còn nợ", "Trạng thái"]} empty={list.length === 0}>
          {pageRows.map((d) => (
            <tr key={d.id}>
              <td className={`${td} whitespace-nowrap`}><Link href={`/subscriptions/${d.id}`} title="Mở đăng ký để thu tiền" className="font-medium text-brand-700 hover:underline">{d.code}</Link></td>
              <td className={`${td} min-w-36`}><Link href={`/members/${d.memberId}`} className="text-brand-700 hover:underline">{d.member.fullName}</Link></td>
              <td className={td}>{d.member.phone}</td>
              <td className={`${td} whitespace-nowrap`}>{d.packageName}</td>
              <td className={`${td} whitespace-nowrap`}>{fmtDate(d.startDate)}</td>
              <td className={`${td} whitespace-nowrap`}>{diffDays(d.startDate, t)} ngày</td>
              <td className={tdNum}>{money(d.finalAmount)}</td>
              <td className={tdNum}>{money(d.paid)}</td>
              <td className={`${tdNum} font-medium text-red-600`}>{money(d.debt)}</td>
              <td className={td}><Badge status={d.status}>{SUB_STATUS_LABEL[d.status]}</Badge></td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-semibold"><td className={td} colSpan={8}>Tổng cộng (tất cả đăng ký còn nợ)</td><td className={tdNum}>{money(total)}</td><td /></tr>
        </Table>
        <Pagination total={list.length} page={page} pageSize={PAGE_SIZE} basePath="/debts" params={sp} />
      </Card>
    </div>
  );
}
