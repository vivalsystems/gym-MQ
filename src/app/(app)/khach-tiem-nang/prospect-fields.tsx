import { Field, inputCls } from "@/components/ui";

type Info = { fullName: string | null; phone: string | null; packageId: number | null; note: string | null };

/** Các ô thông tin khách, dùng chung cho thêm mới và sửa. */
export function ProspectFields({ p, packages }: { p?: Info; packages: { id: number; name: string }[] }) {
  return (
    <>
      <Field label="Họ và tên *"><input name="fullName" defaultValue={p?.fullName ?? ""} className={inputCls} required /></Field>
      <Field label="Số điện thoại *"><input name="phone" type="tel" defaultValue={p?.phone ?? ""} className={inputCls} required /></Field>
      <Field label="Gói quan tâm">
        <select name="packageId" defaultValue={p?.packageId ?? ""} className={inputCls}>
          <option value="">-- Chưa rõ --</option>
          {packages.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
      </Field>
      <Field label="Nhu cầu, ghi chú"><input name="note" defaultValue={p?.note ?? ""} placeholder="Ví dụ: muốn giảm cân, tập buổi tối" className={inputCls} /></Field>
    </>
  );
}
