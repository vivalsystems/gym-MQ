import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { NextStep } from "@/components/next-step";
import { Badge, Card, Field, LinkButton, PageHeader, inputCls } from "@/components/ui";
import { requirePageRole } from "@/lib/auth";
import { CALL_RESULT_LABEL, PROSPECT_STATUS_LABEL } from "@/lib/constants";
import { addDays, toDateInput, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { prospectScope } from "@/lib/scope";
import { isOpen, prospectOwners } from "@/lib/services/prospect";
import { recordCallAction, transferProspectAction, updateProspectAction } from "../actions";
import { ProspectFields } from "../prospect-fields";
import { CallFields } from "./call-fields";

export const metadata: Metadata = { title: "Chi tiết khách tiềm năng" };

/** SC39: một khách tiềm năng, ghi kết quả gọi và lịch sử liên hệ (BR-41). */
export default async function ProspectPage({ params }: PageProps<"/khach-tiem-nang/[id]">) {
  const session = await requirePageRole(ACTION_ROLES.prospectWrite);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const p = await db.prospect.findFirst({
    where: { AND: [{ id }, prospectScope(session) ?? {}] },
    include: { package: true, owner: { select: { id: true, fullName: true } }, member: { select: { id: true, code: true } }, subscription: { select: { id: true, code: true, packageName: true } }, calls: { orderBy: { id: "desc" } } },
  });
  if (!p) notFound();
  const open = isOpen(p);
  const canSell = (ACTION_ROLES.subscriptionWrite as readonly string[]).includes(session.role);
  const canTransfer = (ACTION_ROLES.prospectTransfer as readonly string[]).includes(session.role);
  const [packages, owners, existing] = await Promise.all([
    open ? db.package.findMany({ where: { OR: [{ isActive: true }, { id: p.packageId ?? -1 }] }, select: { id: true, name: true }, orderBy: { code: "asc" } }) : [],
    open && canTransfer ? prospectOwners() : [],
    open && p.phone ? db.member.findUnique({ where: { phone: p.phone }, select: { id: true, code: true } }) : null,
  ]);
  const sell = `/subscriptions/new?prospectId=${p.id}`;
  const rows: [string, React.ReactNode][] = [
    ["Điện thoại", p.phone && <a href={`tel:${p.phone}`} className="font-medium text-brand-700 hover:underline">{p.phone}</a>],
    ["Gói quan tâm", p.package?.name ?? "Chưa rõ"],
    ["Hẹn gọi lại", p.nextCallAt && fmtDate(p.nextCallAt)],
    ["Nhu cầu, ghi chú", p.note],
    ["Phụ trách", p.owner.fullName],
    ["Ngày thêm", fmtDate(p.createdAt)],
    ["Hồ sơ hội viên", (p.member ?? existing) && <Link href={`/members/${(p.member ?? existing)!.id}`} className="font-medium text-brand-700 hover:underline">{(p.member ?? existing)!.code}</Link>],
    // Mã đăng ký chỉ dẫn tới trang được khi vai đang xem có quyền; Sale là người bán nên luôn xem được
    ["Đã mua", p.subscription && <Link href={`/subscriptions/${p.subscription.id}`} className="font-medium text-brand-700 hover:underline">{p.subscription.packageName} ({p.subscription.code})</Link>],
    ["Lý do không mua", p.lostReason],
  ];
  return (
    <div className="max-w-4xl">
      <PageHeader title={p.fullName ?? `Khách #${p.id}`} subtitle={p.status === "LOST" ? "Đã xóa họ tên, số điện thoại và ghi chú của khách" : undefined}
        actions={<><Badge status={p.status}>{PROSPECT_STATUS_LABEL[p.status]}</Badge>{p.status === "OPEN" && canSell && <LinkButton href={sell} variant="secondary">Khách mua ngay: lập gói</LinkButton>}</>} />
      {p.status === "AGREED" && (canSell
        ? <NextStep text="khách đã đồng ý mua, lập gói và thu tiền." href={sell} label="Lập gói" />
        : <p data-testid="buoc-tiep" className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-slate-700"><span className="font-semibold text-brand-700">Bước tiếp theo: </span>lễ tân lập gói và thu tiền. Khách đổi ý thì ghi thêm một kết quả gọi.</p>)}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {open && (
          <Card title="Ghi kết quả gọi" className="lg:col-span-2">
            <ActionForm action={recordCallAction.bind(null, p.id)} submitLabel="Lưu kết quả" toast resetOnSuccess>
              <CallFields key={p.calls.length} tomorrow={toDateInput(addDays(today(), 1))} min={toDateInput(today())} />
            </ActionForm>
          </Card>
        )}
        <Card title="Thông tin khách">
          <dl className="space-y-2 text-sm">
            {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-slate-800">{v}</dd></div>)}
          </dl>
          {open && (
            <details className="mt-4 border-t border-slate-100 pt-3">
              <summary className="cursor-pointer text-sm font-medium text-brand-700">Sửa thông tin</summary>
              <ActionForm action={updateProspectAction.bind(null, p.id)} submitLabel="Lưu thông tin" variant="secondary" toast className="mt-3"><ProspectFields p={p} packages={packages} /></ActionForm>
            </details>
          )}
          {open && canTransfer && (
            <details className="mt-3 border-t border-slate-100 pt-3">
              <summary className="cursor-pointer text-sm font-medium text-brand-700">Chuyển người phụ trách</summary>
              <ActionForm action={transferProspectAction.bind(null, p.id)} submitLabel="Chuyển" variant="secondary" toast className="mt-3">
                <Field label="Nhân viên phụ trách (hưởng hoa hồng)">
                  <select name="ownerId" defaultValue={p.owner.id} className={inputCls}>{owners.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.code})</option>)}</select>
                </Field>
              </ActionForm>
            </details>
          )}
        </Card>
        <Card title="Lịch sử liên hệ">
          {p.calls.length === 0 && <p className="text-sm text-slate-500">Chưa gọi lần nào.</p>}
          <ul className="divide-y divide-slate-100 text-sm">
            {p.calls.map((c) => (
              <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                <span className="font-medium text-slate-800">{CALL_RESULT_LABEL[c.result]}</span>{c.nextCallAt && <span className="text-slate-600">, hẹn {fmtDate(c.nextCallAt)}</span>}
                {c.note && <span className="block text-slate-700">{c.note}</span>}
                <span className="block text-xs text-slate-500">{fmtDateTime(c.at)} · {c.actorName}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
