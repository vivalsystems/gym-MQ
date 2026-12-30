import type { Metadata } from "next";
import Link from "next/link";
import { ACTION_ROLES } from "@/lib/permissions";
import { requirePageRole } from "@/lib/auth";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { toDateInput, today } from "@/lib/dates";
import { money, pct } from "@/lib/format";
import { getNumber } from "@/lib/settings";
import { ActionForm } from "@/components/action-form";
import { MemberSelect } from "@/components/member-select";
import { Card, Field, PageHeader, inputCls } from "@/components/ui";
import { prospectForSale } from "@/lib/services/prospect";
import { createSubscriptionAction, saleSlotSearch } from "../actions";
import { PackageFields } from "./package-fields";

export const metadata: Metadata = { title: "Đăng ký gói mới" };

export default async function NewSubscriptionPage({ searchParams }: PageProps<"/subscriptions/new">) {
  await requirePageRole(ACTION_ROLES.subscriptionWrite);
  const sp = await searchParams;
  const prospectId = typeof sp.prospectId === "string" ? Number(sp.prospectId) : NaN;
  const prospect = Number.isInteger(prospectId) ? await prospectForSale(prospectId) : null;
  const [members, packages, employees, maxDiscount] = await Promise.all([
    prospect ? [] : db.member.findMany({ where: { status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
    db.package.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    db.employee.findMany({ where: { status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
    getNumber("MAX_DISCOUNT_RATE"),
  ]);
  const trainers = employees.filter((e) => e.position === "TRAINER");
  const sellers = employees.filter((e) => ["SALES", "RECEPTIONIST", "TRAINER", "MANAGER"].includes(e.position));
  return (
    <div className="max-w-3xl">
      <PageHeader title="Đăng ký gói mới" subtitle={`Giảm giá tối đa ${pct(maxDiscount)} giá niêm yết. Ngày kết thúc và thành tiền được tính tự động.`} />
      {sp.prospectId && !prospect && <p role="alert" className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">Khách tiềm năng này đã được đóng hoặc không tồn tại. Kiểm tra lại ở trang Khách tiềm năng trước khi lập gói.</p>}
      <Card>
        <ActionForm action={createSubscriptionAction} submitLabel="Lưu đăng ký">
          <input type="hidden" name="requestKey" defaultValue={randomUUID()} />
          <div className="grid gap-3 md:grid-cols-2">
            {prospect ? <ProspectBox p={prospect} /> : <div className="text-sm">
              <div className="mb-1 flex justify-between gap-2"><span className="font-medium text-slate-700">Hội viên *</span><Link href="/members/new" className="font-medium text-brand-700 hover:underline">Khách mới: thêm hội viên</Link></div>
              <MemberSelect members={members.map((m) => ({ id: m.id, code: m.code, fullName: m.fullName, phone: m.phone }))} initial={typeof sp.memberId === "string" ? sp.memberId : ""} />
            </div>}
            <PackageFields
              initialId={prospect?.packageId ? String(prospect.packageId) : ""}
              packages={packages.map((p) => ({ id: p.id, type: p.type, label: `${p.name} - ${money(p.price)}` }))}
              trainers={trainers.map((t) => ({ id: t.id, fullName: t.fullName }))}
              search={saleSlotSearch}
            />
            <Field label="Ngày bắt đầu *"><input type="date" name="startDate" defaultValue={toDateInput(today())} className={inputCls} /></Field>
            <Field label="Giảm giá (đồng)"><input type="number" name="discount" step={1000} defaultValue={0} className={inputCls} /></Field>
            {!prospect && <Field label="Nhân viên tư vấn (hưởng hoa hồng)">
              <select name="saleEmployeeId" className={inputCls}>
                <option value="">-- Không có --</option>
                {sellers.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.code})</option>)}
              </select>
            </Field>}
            <Field label="Thu ngay (đồng)"><input type="number" name="initialPayment" step={1000} defaultValue={0} className={inputCls} /></Field>
            <Field label="Phương thức thanh toán">
              <select name="paymentMethod" className={inputCls}>
                <option value="CASH">Tiền mặt</option><option value="TRANSFER">Chuyển khoản</option><option value="CARD">Thẻ</option>
              </select>
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}

/** BR-41: khách lấy từ danh sách tiềm năng, lễ tân không nhập lại; người hưởng hoa hồng cố định là người phụ trách. */
function ProspectBox({ p }: { p: NonNullable<Awaited<ReturnType<typeof prospectForSale>>> }) {
  return (
    <div data-testid="khach-tiem-nang" className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-slate-700 md:col-span-2">
      <input type="hidden" name="prospectId" value={p.id} />
      <input type="hidden" name="existingMemberId" value={p.existing?.id ?? ""} />
      {/* Để "Kiểm tra HLV rảnh" tránh lịch sẵn có của hội viên */}
      {p.existing && <input type="hidden" name="memberId" value={p.existing.id} />}
      <div className="font-semibold text-slate-900">{p.fullName} · {p.phone}</div>
      <div>{p.existing
        ? `Số này đã có hồ sơ ${p.existing.code} (${p.existing.fullName})${p.existing.status === "ACTIVE" ? "" : ", đang ngừng hoạt động và sẽ được mở lại"}. Gói mới vào hồ sơ đó.`
        : "Khách mới. Lưu đăng ký thì hồ sơ hội viên được tạo luôn."}</div>
      <div>Nhân viên tư vấn, hưởng hoa hồng: <b className="font-medium">{p.owner.fullName}</b> ({p.owner.code})</div>
    </div>
  );
}
