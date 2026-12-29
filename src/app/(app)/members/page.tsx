import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { textContains } from "@/lib/db-kind";
import { requireSession } from "@/lib/auth";
import { memberScope, within } from "@/lib/scope";
import { ACTION_ROLES } from "@/lib/permissions";
import { addDays, today } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import { getNumber } from "@/lib/settings";
import { paidMap, syncSubscriptionStatuses } from "@/lib/services/subscription";
import { PAGE_SIZE } from "@/lib/constants";
import { Icon } from "@/components/icons";
import { Badge, Card, Field, FilterBar, LinkButton, PageHeader, Pagination, Table, inputCls, pageParam, td } from "@/components/ui";

const FILTERS: Record<string, string> = {
  "": "Tất cả",
  active: "Đang tập",
  expiring: "Sắp hết hạn",
  expired: "Không còn gói hiệu lực",
  debt: "Còn nợ",
};

export const metadata: Metadata = { title: "Hội viên" };

export default async function MembersPage({ searchParams }: PageProps<"/members">) {
  const session = await requireSession();
  await syncSubscriptionStatuses();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = typeof sp.f === "string" ? sp.f : "";
  const t = today();
  const warn = await getNumber("EXPIRY_WARNING_DAYS");

  const where = within(memberScope(session), q ? { OR: [{ fullName: textContains(q) }, { phone: { contains: q } }, { code: { contains: q.toUpperCase() } }] } : undefined);
  // Lấy đăng ký bằng điều kiện trên hội viên, không dùng include: include truyền từng id hội viên làm tham số,
  // vượt giới hạn của SQLite khi có hơn khoảng 1.000 hội viên (ADR-014).
  const [members, subs] = await Promise.all([
    db.member.findMany({ where, orderBy: { code: "desc" } }),
    db.subscription.findMany({ where: { status: { not: "CANCELLED" }, member: where }, orderBy: { endDate: "desc" } }),
  ]);
  const subsOf = new Map<number, typeof subs>();
  for (const s of subs) {
    const own = subsOf.get(s.memberId);
    if (own) own.push(s);
    else subsOf.set(s.memberId, [s]);
  }
  const paid = await paidMap(subs.map((s) => s.id));

  const rows = members
    .map((m) => {
      const own = subsOf.get(m.id) ?? [];
      const active = own.find((s) => s.status === "ACTIVE" && s.startDate <= t && s.endDate >= t);
      const debt = own.reduce((sum, s) => sum + s.finalAmount - (paid.get(s.id) ?? 0), 0);
      const expiring = active && active.endDate <= addDays(t, warn);
      return { m, active, debt, expiring };
    })
    .filter((r) =>
      filter === "active" ? r.active : filter === "expiring" ? r.expiring : filter === "expired" ? !r.active : filter === "debt" ? r.debt > 0 : true,
    );

  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const canWrite = (ACTION_ROLES.memberWrite as readonly string[]).includes(session.role);
  return (
    <div>
      <PageHeader title="Hội viên" subtitle={`${rows.length} hội viên`} actions={canWrite && <LinkButton href="/members/new"><Icon name="plus" />Thêm hội viên</LinkButton>} />
      <Card>
        <FilterBar>
          <Field label="Tìm theo tên, SĐT, mã"><input name="q" defaultValue={q} className={inputCls} /></Field>
          <Field label="Tình trạng">
            <select name="f" defaultValue={filter} className={inputCls}>
              {Object.entries(FILTERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </FilterBar>
        <Table head={["Mã", "Họ tên", "Điện thoại", "Gói hiện tại", "Hết hạn", "Công nợ", "Trạng thái"]} empty={rows.length === 0}>
          {pageRows.map(({ m, active, debt, expiring }) => (
            <tr key={m.id}>
              <td className={`${td} text-slate-500`}>{m.code}</td>
              <td className={`${td} whitespace-nowrap`}><Link href={`/members/${m.id}`} className="font-medium text-brand-700 hover:underline">{m.fullName}</Link></td>
              <td className={td}>{m.phone}</td>
              <td className={`${td} whitespace-nowrap`}>{active?.packageName ?? <span className="text-slate-400">Không có</span>}</td>
              <td className={`${td} whitespace-nowrap`}>{active && fmtDate(active.endDate)} {expiring && <Badge tone="amber">Sắp hết</Badge>}</td>
              <td className={td}>{debt > 0 ? <span className="font-medium text-red-600 tabular-nums">{money(debt)}</span> : ""}</td>
              <td className={td}><Badge status={m.status}>{m.status === "ACTIVE" ? "Hoạt động" : "Ngừng"}</Badge></td>
            </tr>
          ))}
        </Table>
        <Pagination total={rows.length} page={page} pageSize={PAGE_SIZE} basePath="/members" params={sp} />
      </Card>
    </div>
  );
}
