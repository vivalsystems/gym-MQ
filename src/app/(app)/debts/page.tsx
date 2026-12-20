import Link from "next/link";
import { debtList } from "@/lib/services/report";
import { syncSubscriptionStatuses } from "@/lib/services/subscription";
import { diffDays, today } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import { SUB_STATUS_LABEL } from "@/lib/constants";
import { Badge, Card, PageHeader, Table, td, tdNum } from "@/components/ui";

export default async function DebtsPage() {
  await syncSubscriptionStatuses();
  const list = await debtList();
  const total = list.reduce((s, d) => s + d.debt, 0);
  const t = today();
  return (
    <div>
      <PageHeader title="Công nợ hội viên" subtitle={`${list.length} đăng ký còn nợ, tổng ${money(total)}. Công nợ = Thành tiền − Tổng phiếu thu hợp lệ.`} />
      <Card>
        <Table head={["Đăng ký", "Hội viên", "Điện thoại", "Gói", "Ngày bắt đầu", "Tuổi nợ", "Thành tiền", "Đã thu", "Còn nợ", "Trạng thái", ""]} empty={list.length === 0}>
          {list.map((d) => (
            <tr key={d.id}>
              <td className={td}>{d.code}</td>
              <td className={td}><Link href={`/members/${d.memberId}`} className="text-blue-700 hover:underline">{d.member.fullName}</Link></td>
              <td className={td}>{d.member.phone}</td>
              <td className={td}>{d.package.name}</td>
              <td className={td}>{fmtDate(d.startDate)}</td>
              <td className={td}>{diffDays(d.startDate, t)} ngày</td>
              <td className={tdNum}>{money(d.finalAmount)}</td>
              <td className={tdNum}>{money(d.paid)}</td>
              <td className={`${tdNum} font-medium text-red-600`}>{money(d.debt)}</td>
              <td className={td}><Badge status={d.status}>{SUB_STATUS_LABEL[d.status]}</Badge></td>
              <td className={td}><Link href={`/subscriptions/${d.id}`} className="text-blue-700 hover:underline">Thu tiền</Link></td>
            </tr>
          ))}
          <tr className="font-semibold"><td className={td} colSpan={8}>Tổng cộng</td><td className={tdNum}>{money(total)}</td><td colSpan={2} /></tr>
        </Table>
      </Card>
    </div>
  );
}
