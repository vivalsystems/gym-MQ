"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Badge, Field, btnSecondary, inputCls, td } from "@/components/ui";
import type { ActionState } from "@/lib/action";
import type { SettingKind } from "@/lib/setting-form";
import { addSettingAction } from "./actions";

type Item = { id: number; text: string; from: string };
export type SettingRowData = {
  key: string;
  label: string;
  kind: SettingKind;
  unit: string | null;
  input: string;
  current: Item | null;
  upcoming: Item[];
  past: Item[];
};

function ValueInput({ row }: { row: SettingRowData }) {
  if (row.kind === "yesno") {
    return <select name="value" defaultValue={row.input} className={inputCls}><option value="1">Có</option><option value="0">Không</option></select>;
  }
  const numeric = row.kind === "percent" || row.kind === "number";
  return <input name="value" type={row.kind === "time" ? "time" : "text"} inputMode={numeric ? "decimal" : undefined} defaultValue={row.input} autoFocus autoComplete="off" className={inputCls} />;
}

/** Một tham số: giá trị đang áp dụng, giá trị sắp áp dụng, giá trị cũ; bấm "Đổi" thì mở form ngay dưới dòng. */
export function SettingRow({ row, canWrite, today }: { row: SettingRowData; canWrite: boolean; today: string }) {
  const [open, setOpen] = useState(false);
  const save = async (prev: ActionState, fd: FormData) => {
    const res = await addSettingAction(prev, fd);
    if (res.ok) setOpen(false);
    return res;
  };
  const unit = row.kind === "percent" ? "%" : row.kind === "number" ? row.unit : null;
  return (
    <>
      <tr data-key={row.key}>
        <td className={td}>
          {row.label}
          {row.past.length > 0 && (
            <details className="mt-1 text-xs text-slate-500">
              <summary className="cursor-pointer">Giá trị cũ ({row.past.length})</summary>
              <ul className="mt-1 space-y-0.5">{row.past.map((p) => <li key={p.id}>Từ {p.from}: {p.text}</li>)}</ul>
            </details>
          )}
        </td>
        <td className={td}>
          <span className="font-medium">{row.current?.text ?? "Chưa có"}</span>
          {row.upcoming.map((u) => (
            <div key={u.id} className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600"><Badge tone="blue">Sắp áp dụng</Badge>{u.text} từ {u.from}</div>
          ))}
        </td>
        <td className={`${td} whitespace-nowrap`}>{row.current?.from}</td>
        {canWrite && (
          <td className={`${td} text-right`}>
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${open ? "Đóng" : "Đổi"}: ${row.label}`} className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${btnSecondary}`}>
              {open ? "Đóng" : "Đổi"}
            </button>
          </td>
        )}
      </tr>
      {open && (
        <tr>
          <td className={td} colSpan={4}>
            <div className="max-w-2xl rounded-lg border border-slate-200 bg-slate-50 p-4">
              <ActionForm action={save} submitLabel="Lưu giá trị mới" toast>
                <input type="hidden" name="key" value={row.key} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={unit ? `Giá trị mới (${unit})` : "Giá trị mới"}><ValueInput row={row} /></Field>
                  <Field label="Áp dụng từ ngày"><input type="date" name="effectiveFrom" defaultValue={today} className={inputCls} /></Field>
                </div>
                <p className="text-xs text-slate-500">Trước ngày này vẫn tính theo giá trị cũ.</p>
              </ActionForm>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
