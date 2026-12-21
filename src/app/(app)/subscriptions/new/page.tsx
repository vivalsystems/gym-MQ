import { ACTION_ROLES } from "@/lib/permissions";
import { requirePageRole } from "@/lib/auth";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { toDateInput, today } from "@/lib/dates";
import { money, pct } from "@/lib/format";
import { getNumber } from "@/lib/settings";
import { ActionForm } from "@/components/action-form";
import { Card, Field, PageHeader, inputCls } from "@/components/ui";
import { createSubscriptionAction } from "../actions";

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
            <Field label="Hội viên *">
              <select name="memberId" defaultValue={typeof sp.memberId === "string" ? sp.memberId : ""} className={inputCls}>
                <option value="">-- Chọn hội viên --</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.fullName} - {m.phone} ({m.code})</option>)}
              </select>
            </Field>
            <Field label="Gói tập *">
              <select name="packageId" className={inputCls}>
                <option value="">-- Chọn gói --</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.name} - {money(p.price)}</option>)}
              </select>
            </Field>
            <Field label="Ngày bắt đầu *"><input type="date" name="startDate" defaultValue={toDateInput(today())} className={inputCls} /></Field>
            <Field label="Giảm giá (đồng)"><input type="number" name="discount" step={1000} defaultValue={0} className={inputCls} /></Field>
            <Field label="Nhân viên tư vấn (hưởng hoa hồng)">
              <select name="saleEmployeeId" className={inputCls}>
                <option value="">-- Không có --</option>
                {sellers.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.code})</option>)}
              </select>
            </Field>
            <Field label="Huấn luyện viên (bắt buộc với gói PT)">
              <select name="trainerId" className={inputCls}>
                <option value="">-- Không có --</option>
                {trainers.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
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
