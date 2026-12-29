import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { textContains } from "@/lib/db-kind";
import { requireSession } from "@/lib/auth";
import { subscriptionScope } from "@/lib/scope";
import { ACTION_ROLES } from "@/lib/permissions";
import { fmtDate, money } from "@/lib/format";
import { SUB_STATUS_LABEL } from "@/lib/constants";
import { paidMap, syncSubscriptionStatuses } from "@/lib/services/subscription";
import { Badge, Card, Field, FilterBar, LinkButton, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";

export const metadata: Metadata = { title: "Đăng ký gói" };

export default async function SubscriptionsPage({ searchParams }: PageProps<"/subscriptions">) {
  const session = await requireSession();
  await syncSubscriptionStatuses();
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  // BR-21, BR-25: Sale chỉ thấy khách do mình bán, HLV chỉ thấy đăng ký mình phụ trách
  const scope = subscriptionScope(session);
  const mineOnly = session.role === "SALES";
  const subs = await db.subscription.findMany({
    where: {
      status: status || undefined,
      ...(scope ? { AND: [scope] } : {}),
      ...(q ? { OR: [{ code: { contains: q.toUpperCase() } }, { member: { fullName: textContains(q) } }] } : {}),
    },
    include: { member: true, package: true, saleEmployee: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const paid = await paidMap(subs.map((s) => s.id));
  const canWrite = (ACTION_ROLES.subscriptionWrite as readonly string[]).includes(session.role);
  return (
    <div>
      <PageHeader title="Đăng ký gói" subtitle={mineOnly ? "Khách hàng do bạn bán (200 gần nhất)" : session.role === "TRAINER" ? "Đăng ký bạn phụ trách PT (200 gần nhất)" : "200 đăng ký gần nhất"} actions={canWrite && <LinkButton href="/subscriptions/new">+ Đăng ký mới</LinkButton>} />
      <Card>
        <FilterBar>
          <Field label="Mã đăng ký / tên hội viên"><input name="q" defaultValue={q} className={inputCls} /></Field>
          <Field label="Trạng thái">
            <select name="status" defaultValue={status} className={inputCls}>
              <option value="">Tất cả</option>
              {Object.entries(SUB_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </FilterBar>
        <Table head={["Mã", "Ngày lập", "Hội viên", "Gói", "Hiệu lực", "Thành tiền", "Đã thu", "Còn nợ", "Sale", "Trạng thái"]} empty={subs.length === 0}>
          {subs.map((s) => {
            const p = paid.get(s.id) ?? 0;
            return (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className={td}><Link href={`/subscriptions/${s.id}`} className="text-blue-700 hover:underline">{s.code}</Link></td>
                <td className={td}>{fmtDate(s.createdAt)}</td>
                <td className={td}>{s.member.fullName}</td>
                <td className={td}>{s.packageName}</td>
                <td className={td}>{fmtDate(s.startDate)} – {fmtDate(s.endDate)}</td>
                <td className={tdNum}>{money(s.finalAmount)}</td>
                <td className={tdNum}>{money(p)}</td>
                <td className={tdNum}>{s.status !== "CANCELLED" && s.finalAmount - p > 0 ? <span className="text-red-600">{money(s.finalAmount - p)}</span> : ""}</td>
                <td className={td}>{s.saleEmployee?.fullName}</td>
                <td className={td}><Badge status={s.status}>{SUB_STATUS_LABEL[s.status]}</Badge></td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
