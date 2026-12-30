import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Badge, Card, Field, FilterBar, LinkButton, PageHeader, Pagination, Table, inputCls, pageParam, td } from "@/components/ui";
import type { Prisma } from "@/generated/prisma/client";
import { requirePageRole } from "@/lib/auth";
import { CALL_RESULT_LABEL, PAGE_SIZE, PROSPECT_STATUS_LABEL } from "@/lib/constants";
import { today } from "@/lib/dates";
import { db } from "@/lib/db";
import { textContains } from "@/lib/db-kind";
import { fmtDate } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { prospectScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Khách tiềm năng" };

const FILTERS: Record<string, { label: string; where: () => Prisma.ProspectWhereInput }> = {
  "": { label: "Đang chăm và chờ lập gói", where: () => ({ status: { in: ["OPEN", "AGREED"] } }) },
  due: { label: "Cần gọi hôm nay", where: () => ({ status: "OPEN", nextCallAt: { lte: today() } }) },
  agreed: { label: "Chờ lập gói", where: () => ({ status: "AGREED" }) },
  won: { label: "Đã mua", where: () => ({ status: "WON" }) },
  lost: { label: "Không mua", where: () => ({ status: "LOST" }) },
};

/** SC38: danh sách khách tiềm năng (BR-41). Sale chỉ thấy khách của mình. */
export default async function ProspectsPage({ searchParams }: PageProps<"/khach-tiem-nang">) {
  const session = await requirePageRole(ACTION_ROLES.prospectWrite);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const f = typeof sp.f === "string" && Object.hasOwn(FILTERS, sp.f) ? sp.f : "";
  const where: Prisma.ProspectWhereInput = {
    AND: [prospectScope(session) ?? {}, FILTERS[f].where(), q ? { OR: [{ fullName: textContains(q) }, { phone: { contains: q } }] } : {}],
  };
  const total = await db.prospect.count({ where });
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const rows = await db.prospect.findMany({
    where,
    include: { package: { select: { name: true } }, owner: { select: { fullName: true } }, calls: { orderBy: { id: "desc" }, take: 1 } },
    // AGREED đứng trước OPEN theo bảng chữ cái: khách chờ lập gói lên đầu, rồi tới ngày hẹn sớm nhất
    orderBy: f === "won" || f === "lost" ? [{ closedAt: "desc" }, { id: "desc" }] : [{ status: "asc" }, { nextCallAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const all = session.role !== "SALES";
  const t = today();
  return (
    <div>
      <PageHeader title="Khách tiềm năng" subtitle="Người đã hỏi giá mà chưa mua. Khách đồng ý thì lễ tân lập gói, không phải nhập lại." actions={<LinkButton href="/khach-tiem-nang/new"><Icon name="plus" />Thêm khách</LinkButton>} />
      <Card>
        <FilterBar>
          <Field label="Tìm theo tên, SĐT"><input name="q" defaultValue={q} className={inputCls} /></Field>
          <Field label="Tình trạng">
            <select name="f" defaultValue={f} className={inputCls}>
              {Object.entries(FILTERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
        </FilterBar>
        <Table head={["Khách", "Điện thoại", "Gói quan tâm", "Hẹn gọi lại", "Lần gọi gần nhất", ...(all ? ["Phụ trách"] : []), "Tình trạng"]} empty={rows.length === 0}>
          {rows.map((p) => (
            <tr key={p.id}>
              <td className={`${td} whitespace-nowrap`}><Link href={`/khach-tiem-nang/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.fullName ?? `Khách #${p.id} (đã xóa tên)`}</Link></td>
              <td className={td}>{p.phone}</td>
              <td className={td}>{p.package?.name ?? <span className="text-slate-400">Chưa rõ</span>}</td>
              <td className={`${td} whitespace-nowrap`}>{p.nextCallAt && fmtDate(p.nextCallAt)} {p.nextCallAt && p.nextCallAt < t && <Badge tone="red">Trễ hẹn</Badge>}{p.nextCallAt?.getTime() === t.getTime() && <Badge tone="amber">Hôm nay</Badge>}</td>
              <td className={td}>{p.calls[0] ? <>{CALL_RESULT_LABEL[p.calls[0].result]}<span className="block text-xs text-slate-500">{fmtDate(p.calls[0].at)}</span></> : <span className="text-slate-400">Chưa gọi</span>}</td>
              {all && <td className={`${td} whitespace-nowrap`}>{p.owner.fullName}</td>}
              <td className={td}><Badge status={p.status}>{PROSPECT_STATUS_LABEL[p.status]}</Badge></td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} pageSize={PAGE_SIZE} basePath="/khach-tiem-nang" params={sp} />
      </Card>
    </div>
  );
}
