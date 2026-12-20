import Link from "next/link";
import { db } from "@/lib/db";
import { addDays, parseDateInput, toDateInput, periodRange, periodOf, today } from "@/lib/dates";
import { fmtDateTime, money } from "@/lib/format";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { Badge, Card, Field, FilterBar, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const sp = await searchParams;
  const { from: monthStart } = periodRange(periodOf(today()));
  const fromS = typeof sp.from === "string" && sp.from ? sp.from : toDateInput(monthStart);
  const toS = typeof sp.to === "string" && sp.to ? sp.to : toDateInput(today());
  const method = typeof sp.method === "string" ? sp.method : "";
  const payments = await db.payment.findMany({
    where: { paidAt: { gte: parseDateInput(fromS), lt: addDays(parseDateInput(toS), 1) }, method: method || undefined },
    include: { member: true, subscription: { include: { package: true } }, receivedBy: true },
    orderBy: { paidAt: "desc" },
  });
  const valid = payments.filter((p) => p.status === "VALID");
  const total = valid.reduce((s, p) => s + p.amount, 0);
  return (
    <div>
      <PageHeader title="Phiếu thu" subtitle={`${valid.length} phiếu hợp lệ, tổng ${money(total)}`} />
      <Card>
        <FilterBar>
          <Field label="Từ ngày"><input type="date" name="from" defaultValue={fromS} className={inputCls} /></Field>
          <Field label="Đến ngày"><input type="date" name="to" defaultValue={toS} className={inputCls} /></Field>
          <Field label="Phương thức">
            <select name="method" defaultValue={method} className={inputCls}>
              <option value="">Tất cả</option>
              {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </FilterBar>
        <Table head={["Mã", "Thời gian", "Hội viên", "Đăng ký", "Số tiền", "Phương thức", "Người thu", "Trạng thái"]} empty={payments.length === 0}>
          {payments.map((p) => (
            <tr key={p.id} className={p.status === "VOID" ? "text-slate-400" : ""}>
              <td className={td}>{p.code}</td>
              <td className={td}>{fmtDateTime(p.paidAt)}</td>
              <td className={td}>{p.member.fullName}</td>
              <td className={td}><Link href={`/subscriptions/${p.subscriptionId}`} className="text-blue-700 hover:underline">{p.subscription.code}</Link> <span className="text-xs text-slate-500">{p.subscription.package.name}</span></td>
              <td className={tdNum}>{money(p.amount)}</td>
              <td className={td}>{PAYMENT_METHOD_LABEL[p.method]}</td>
              <td className={td}>{p.receivedBy?.fullName}</td>
              <td className={td}><Badge status={p.status}>{p.status === "VALID" ? "Hợp lệ" : "Đã hủy"}</Badge></td>
            </tr>
          ))}
          <tr className="font-semibold"><td className={td} colSpan={4}>Tổng phiếu hợp lệ</td><td className={tdNum}>{money(total)}</td><td colSpan={3} /></tr>
        </Table>
      </Card>
    </div>
  );
}
