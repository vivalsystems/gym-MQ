import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Card, Field, PageHeader, inputCls } from "@/components/ui";
import { requirePageRole } from "@/lib/auth";
import { addDays, toDateInput, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { ACTION_ROLES } from "@/lib/permissions";
import { prospectOwners } from "@/lib/services/prospect";
import { createProspectAction } from "../actions";
import { ProspectFields } from "../prospect-fields";

export const metadata: Metadata = { title: "Thêm khách tiềm năng" };

export default async function NewProspectPage() {
  const session = await requirePageRole(ACTION_ROLES.prospectWrite);
  const [packages, owners] = await Promise.all([
    db.package.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { code: "asc" } }),
    session.role === "SALES" ? [] : prospectOwners(),
  ]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Thêm khách tiềm năng" subtitle="Người đã hỏi giá mà chưa mua. Tới ngày hẹn, khách hiện ở Việc hôm nay của người phụ trách." />
      <Card>
        <ActionForm action={createProspectAction} submitLabel="Lưu khách" draftKey="khach-tiem-nang">
          <div className="grid gap-3 md:grid-cols-2">
            <ProspectFields packages={packages} />
            <Field label="Hẹn gọi lại ngày *"><input type="date" name="nextCallAt" min={toDateInput(today())} defaultValue={toDateInput(addDays(today(), 1))} className={inputCls} required /></Field>
            {session.role !== "SALES" && (
              <Field label="Nhân viên phụ trách (hưởng hoa hồng) *">
                <select name="ownerId" className={inputCls} required>
                  <option value="">-- Chọn nhân viên --</option>
                  {owners.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.code})</option>)}
                </select>
              </Field>
            )}
          </div>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" name="consent" className="mt-0.5 h-4 w-4 accent-brand-600" />
            <span>Khách đã đồng ý cho phòng gym lưu số điện thoại và gọi lại tư vấn. Khách không mua thì thông tin này bị xóa.</span>
          </label>
        </ActionForm>
      </Card>
    </div>
  );
}
