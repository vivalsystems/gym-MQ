import { Field, inputCls } from "@/components/ui";
import { toDateInput } from "@/lib/dates";
import type { Member } from "@/generated/prisma/client";

export function MemberFields({ m }: { m?: Member }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Họ và tên *"><input name="fullName" defaultValue={m?.fullName} className={inputCls} required /></Field>
      <Field label="Số điện thoại *"><input name="phone" defaultValue={m?.phone} className={inputCls} required /></Field>
      <Field label="Giới tính">
        <select name="gender" defaultValue={m?.gender ?? ""} className={inputCls}>
          <option value="">--</option><option value="M">Nam</option><option value="F">Nữ</option>
        </select>
      </Field>
      <Field label="Ngày sinh"><input type="date" name="birthDate" defaultValue={m?.birthDate ? toDateInput(m.birthDate) : ""} className={inputCls} /></Field>
      <Field label="Email"><input name="email" defaultValue={m?.email ?? ""} className={inputCls} /></Field>
      <Field label="Địa chỉ"><input name="address" defaultValue={m?.address ?? ""} className={inputCls} /></Field>
      <Field label="Ghi chú" className="md:col-span-2"><textarea name="note" defaultValue={m?.note ?? ""} className={inputCls} rows={2} /></Field>
      {m && (
        <Field label="Trạng thái">
          <select name="status" defaultValue={m.status} className={inputCls}>
            <option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Ngừng hoạt động</option>
          </select>
        </Field>
      )}
    </div>
  );
}
