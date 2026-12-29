"use client";

import { useState } from "react";
import { money } from "@/lib/format";
import { conflicts } from "@/lib/package-access";
import type { PackageOption } from "@/lib/services/packages";

const GROUPS: { title: string; has: (p: PackageOption) => boolean }[] = [
  { title: "Tập tự do", has: (p) => p.type !== "PT" && p.gymAccess },
  { title: "Lớp nhóm", has: (p) => p.type !== "PT" && !p.gymAccess },
  { title: "Tập riêng với HLV (PT)", has: (p) => p.type === "PT" },
];

/**
 * Chọn một hoặc nhiều gói, gửi lên dưới tên `packageIds` (BR-36). Chọn gói trùng quyền với gói đang chọn thì gói cũ tự bỏ,
 * nên khách đổi "Gói 1 tháng" sang "Gói 6 tháng" chỉ cần một lần bấm.
 */
export function PackagePicker({ packages, value, onChange, legend }: { packages: PackageOption[]; value: number[]; onChange: (ids: number[]) => void; legend: string }) {
  const chosen = packages.filter((p) => value.includes(p.id));
  const toggle = (p: PackageOption) =>
    onChange(value.includes(p.id) ? value.filter((id) => id !== p.id) : [...chosen.filter((x) => !conflicts(x, p)).map((x) => x.id), p.id]);
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700">{legend}</legend>
      {GROUPS.map((g) => {
        const list = packages.filter(g.has);
        if (list.length === 0) return null;
        return (
          <div key={g.title} className="mt-2">
            <div className="mb-1 text-xs font-medium text-slate-500">{g.title}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-600 has-focus-visible:ring-2 has-focus-visible:ring-brand-500/40">
                  <input type="checkbox" name="packageIds" value={p.id} checked={value.includes(p.id)} onChange={() => toggle(p)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2 font-medium text-slate-800"><span>{p.name}</span><span className="whitespace-nowrap tabular-nums">{money(p.price)}</span></span>
                    <span className="text-xs text-slate-500">{p.summary}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        );
      })}
      <p role="note" data-testid="tong-goi" className="mt-2 text-sm text-slate-600">
        {chosen.length === 0 ? "Chưa chọn gói nào." : <>Đã chọn {chosen.length} gói, tổng <b className="tabular-nums text-slate-900">{money(chosen.reduce((s, p) => s + p.price, 0))}</b></>}
      </p>
    </fieldset>
  );
}

/** Bản tự giữ trạng thái cho trang đăng ký của khách. */
export function PackageChoice({ packages, legend }: { packages: PackageOption[]; legend: string }) {
  const [ids, setIds] = useState<number[]>([]);
  return <PackagePicker packages={packages} value={ids} onChange={setIds} legend={legend} />;
}
