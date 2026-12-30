import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { addDays, parseDateInput, toDateInput, periodRange, periodOf, today } from "@/lib/dates";
import { fmtDateTime, money } from "@/lib/format";
import { ASSUMED_PAYMENT, REAL_PAYMENT } from "@/lib/services/payment";
import { ASSUMED_METHOD, PAGE_SIZE, PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { Badge, Card, Field, FilterBar, LinkButton, PageHeader, Pagination, Table, inputCls, pageParam, td, tdNum } from "@/components/ui";

export const metadata: Metadata = { title: "Phiếu thu" };

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const session = await requireSession();
  const canVoid = (ACTION_ROLES.paymentVoid as readonly string[]).includes(session.role);
  const canWrite = (ACTION_ROLES.paymentWrite as readonly string[]).includes(session.role);
  const sp = await searchParams;
  const { from: monthStart } = periodRange(periodOf(today()));
  const fromS = typeof sp.from === "string" && sp.from ? sp.from : toDateInput(monthStart);
  const toS = typeof sp.to === "string" && sp.to ? sp.to : toDateInput(today());
  const method = typeof sp.method === "string" ? sp.method : "";
  const where = { paidAt: { gte: parseDateInput(fromS), lt: addDays(parseDateInput(toS), 1) }, method: method || undefined };
  // Tổng tính trên toàn bộ kết quả lọc bằng CSDL; chỉ đọc các phiếu của trang đang xem (ADR-014).
  const [count, valid, assumed] = await Promise.all([
    db.payment.count({ where }),
    db.payment.aggregate({ where: { AND: [where, REAL_PAYMENT] }, _count: true, _sum: { amount: true } }),
    db.payment.aggregate({ where: { AND: [where, ASSUMED_PAYMENT] }, _count: true, _sum: { amount: true } }),
  ]);
  const total = valid._sum.amount ?? 0;
  const assumedNote = assumed._count > 0 ? `. Ngoài ra ${assumed._count} phiếu giả định đã thu, ${money(assumed._sum.amount ?? 0)}, không tính vào tổng` : "";
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(count / PAGE_SIZE)));
  const pageRows = await db.payment.findMany({
    where,
    include: { member: true, subscription: { include: { package: true } }, receivedBy: true },
    orderBy: [{ paidAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  return (
    <div>
      <PageHeader title="Phiếu thu" subtitle={`${valid._count} phiếu hợp lệ, tổng ${money(total)}${assumedNote}. Bấm mã đăng ký để in lại${canVoid ? " hoặc hủy" : ""} phiếu.`} actions={canWrite && <LinkButton href="/payments/new">+ Lập phiếu thu</LinkButton>} />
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
        <Table head={["Mã", "Thời gian", "Hội viên", "Đăng ký", "Số tiền", "Phương thức", "Người thu", "Trạng thái"]} empty={count === 0}>
          {pageRows.map((p) => (
            <tr key={p.id} className={p.status === "VOID" ? "text-slate-400" : ""}>
              <td className={td}>{p.code}</td>
              <td className={td}>{fmtDateTime(p.paidAt)}</td>
              <td className={td}>{p.member.fullName}</td>
              <td className={td}><Link href={`/subscriptions/${p.subscriptionId}`} className="text-brand-700 hover:underline">{p.subscription.code}</Link> <span className="text-xs text-slate-500">{p.subscription.package.name}</span></td>
              <td className={tdNum}>{money(p.amount)}</td>
              <td className={td}>{p.method === ASSUMED_METHOD ? <Badge tone="amber">{PAYMENT_METHOD_LABEL[p.method]}</Badge> : PAYMENT_METHOD_LABEL[p.method]}</td>
              <td className={td}>{p.receivedBy?.fullName}</td>
              <td className={td}><Badge status={p.status}>{p.status === "VALID" ? "Hợp lệ" : "Đã hủy"}</Badge></td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-semibold"><td className={td} colSpan={4}>Tổng thực thu, phiếu hợp lệ (toàn bộ kết quả lọc)</td><td className={tdNum}>{money(total)}</td><td colSpan={3} /></tr>
        </Table>
        <Pagination total={count} page={page} pageSize={PAGE_SIZE} basePath="/payments" params={sp} />
      </Card>
    </div>
  );
}
