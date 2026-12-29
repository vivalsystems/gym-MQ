import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { SETTING_KEYS } from "@/lib/settings";
import { toDateInput, today } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, PageHeader, Table, inputCls, td } from "@/components/ui";
import { addSettingAction } from "./actions";

export const metadata: Metadata = { title: "Tham số" };

export default async function SettingsPage() {
  const session = await requireSession();
  const rows = await db.setting.findMany({ orderBy: [{ key: "asc" }, { effectiveFrom: "desc" }] });
  const now = new Date();
  // Giá trị đang áp dụng = bản ghi mới nhất có effectiveFrom <= hôm nay
  const current = new Set<number>();
  for (const k of SETTING_KEYS) {
    const r = rows.find((x) => x.key === k && x.effectiveFrom <= now);
    if (r) current.add(r.id);
  }
  return (
    <div>
      <PageHeader title="Bảng tham số nghiệp vụ" subtitle="Thay đổi tham số bằng cách thêm giá trị mới có ngày hiệu lực; số liệu quá khứ giữ nguyên theo giá trị cũ" />
      <Card>
        <Table head={["Mã tham số", "Diễn giải", "Giá trị", "Đơn vị", "Hiệu lực từ", ""]}>
          {rows.map((r) => (
            <tr key={r.id} className={current.has(r.id) ? "" : "text-slate-400"}>
              <td className={`${td} font-mono text-xs`}>{r.key}</td><td className={td}>{r.description}</td>
              <td className={`${td} font-medium`}>{r.value}</td><td className={td}>{r.unit}</td><td className={td}>{fmtDate(r.effectiveFrom)}</td>
              <td className={td}>{current.has(r.id) ? <Badge tone="green">Đang áp dụng</Badge> : r.effectiveFrom > now ? <Badge tone="blue">Sắp áp dụng</Badge> : <Badge>Hết hiệu lực</Badge>}</td>
            </tr>
          ))}
        </Table>
      </Card>
      {(ACTION_ROLES.settingWrite as readonly string[]).includes(session.role) && (
        <Card title="Thêm giá trị mới" className="mt-4">
          <ActionForm action={addSettingAction} submitLabel="Thêm" inline>
            <Field label="Tham số"><select name="key" className={inputCls}>{SETTING_KEYS.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Giá trị"><input name="value" className={inputCls} /></Field>
            <Field label="Hiệu lực từ"><input type="date" name="effectiveFrom" defaultValue={toDateInput(today())} className={inputCls} /></Field>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
