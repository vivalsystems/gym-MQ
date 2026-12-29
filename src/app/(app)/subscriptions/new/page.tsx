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
import { createSubscriptionAction, saleSlotSearch } from "../actions";
import { PackageFields } from "./package-fields";

export const metadata: Metadata = { title: "Đăng ký gói mới" };

export default async function NewSubscriptionPage({ searchParams }: PageProps<"/subscriptions/new">) {
  await requirePageRole(ACTION_ROLES.subscriptionWrite);
  const sp = await searchParams;
  const [members, packages, employees, maxDiscount] = await Promise.all([
    db.member.findMany({ where: { status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
    db.package.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    db.employee.findMany({ where: { status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
    getNumber("MAX_DISCOUNT_RATE"),
  ]);
  const trainers = employees.filter((e) => e.position === "TRAINER");
  const sellers = employees.filter((e) => ["SALES", "RECEPTIONIST", "TRAINER", "MANAGER"].includes(e.position));
  return (
    <div className="max-w-3xl">
      <PageHeader title="Đăng ký gói mới" subtitle={`Giảm giá tối đa ${pct(maxDiscount)} giá niêm yết. Ngày kết thúc và thành tiền được tính tự động.`} />
      <Card>
        <ActionForm action={createSubscriptionAction} submitLabel="Lưu đăng ký">
          <input type="hidden" name="requestKey" defaultValue={randomUUID()} />
          <div className="grid gap-3 md:grid-cols-2">
            <div className="text-sm">
              <div className="mb-1 flex justify-between gap-2"><span className="font-medium text-slate-700">Hội viên *</span><Link href="/members/new" className="font-medium text-brand-700 hover:underline">Khách mới: thêm hội viên</Link></div>
              <MemberSelect members={members.map((m) => ({ id: m.id, code: m.code, fullName: m.fullName, phone: m.phone }))} initial={typeof sp.memberId === "string" ? sp.memberId : ""} />
            </div>
            <PackageFields
              packages={packages.map((p) => ({ id: p.id, type: p.type, label: `${p.name} - ${money(p.price)}` }))}
              trainers={trainers.map((t) => ({ id: t.id, fullName: t.fullName }))}
              search={saleSlotSearch}
            />
            <Field label="Ngày bắt đầu *"><input type="date" name="startDate" defaultValue={toDateInput(today())} className={inputCls} /></Field>
            <Field label="Giảm giá (đồng)"><input type="number" name="discount" step={1000} defaultValue={0} className={inputCls} /></Field>
            <Field label="Nhân viên tư vấn (hưởng hoa hồng)">
              <select name="saleEmployeeId" className={inputCls}>
                <option value="">-- Không có --</option>
                {sellers.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.code})</option>)}
              </select>
            </Field>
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
