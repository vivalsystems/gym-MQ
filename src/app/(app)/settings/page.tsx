import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { SETTING_KEYS, type SettingKey } from "@/lib/settings";
import { groupSettings, settingInput, settingKind, settingLabel, showSetting } from "@/lib/setting-form";
import { toDateInput, today } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { Card, PageHeader, Table } from "@/components/ui";
import { SettingRow, type SettingRowData } from "./setting-row";

export const metadata: Metadata = { title: "Tham số" };

export default async function SettingsPage() {
  const session = await requireSession();
  const canWrite = (ACTION_ROLES.settingWrite as readonly string[]).includes(session.role);
  const all = await db.setting.findMany({ orderBy: { effectiveFrom: "desc" } });
  const now = new Date();
  const rowOf = (key: SettingKey): SettingRowData => {
    const rows = all.filter((r) => r.key === key);
    const item = (r: (typeof rows)[number]) => ({ id: r.id, text: showSetting(key, r.value, r.unit), from: fmtDate(r.effectiveFrom) });
    // Đang áp dụng = bản ghi mới nhất có effectiveFrom <= hôm nay, giống getSetting
    const [current, ...past] = rows.filter((r) => r.effectiveFrom <= now);
    const latest = current ?? rows[0];
    return {
      key,
      label: latest ? settingLabel(latest.description) : key,
      kind: settingKind(key),
      unit: latest?.unit ?? null,
      input: latest ? settingInput(key, latest.value) : "",
      current: current ? item(current) : null,
      upcoming: rows.filter((r) => r.effectiveFrom > now).reverse().map(item),
      past: past.map(item),
    };
  };
  const groups = groupSettings(SETTING_KEYS);
  const head = ["Tham số", "Đang áp dụng", "Từ ngày", ...(canWrite ? [""] : [])];
  return (
    <div>
      <PageHeader
        title="Bảng tham số nghiệp vụ"
        subtitle={canWrite ? "Bấm \"Đổi\" ở dòng cần sửa, nhập giá trị mới và ngày bắt đầu áp dụng. Số liệu trước ngày đó giữ nguyên." : "Giá trị đang áp dụng, sắp áp dụng và giá trị cũ. Chỉ Quản lý được đổi."}
      />
      <nav aria-label="Nhóm tham số" className="mb-4 flex flex-wrap gap-2">
        {groups.map((g) => <a key={g.id} href={`#${g.id}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">{g.title}</a>)}
      </nav>
      <div className="space-y-4">
        {groups.map((g) => (
          <div key={g.id} id={g.id} className="scroll-mt-20">
            <Card title={g.title} className="[&_th:nth-child(2)]:w-[34%] [&_th:nth-child(3)]:w-32 [&_th:nth-child(4)]:w-24" actions={g.note && <span className="text-sm text-slate-500">{g.note}</span>}>
              <Table head={head}>
                {g.keys.map((k) => <SettingRow key={k} row={rowOf(k)} canWrite={canWrite} today={toDateInput(today())} />)}
              </Table>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
}
