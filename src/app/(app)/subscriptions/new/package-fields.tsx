"use client";

import { useState } from "react";
import { PtSlotPicker, type SlotSearch } from "@/components/pt-slot-picker";
import { Field, inputCls } from "@/components/ui";
import type { PtPattern } from "@/lib/pt-pattern";

type Pkg = { id: number; label: string; type: string };

/** Ô chọn gói; gói PT thì hiện thêm phần chọn HLV và khung giờ cố định (BR-33). */
export function PackageFields({ packages, trainers, search, initial }: {
  packages: Pkg[]; trainers: { id: number; fullName: string }[]; search: (fd: FormData) => Promise<SlotSearch>;
  /** Gói và khung giờ khách đã chọn khi đăng ký trực tuyến (BR-36) */
  initial?: { packageId: number; pattern: PtPattern };
}) {
  const [packageId, setPackageId] = useState(String(initial?.packageId ?? ""));
  const [fixed, setFixed] = useState(true);
  const isPt = packages.find((p) => String(p.id) === packageId)?.type === "PT";
  return (
    <>
      <Field label="Gói tập *">
        <select name="packageId" value={packageId} onChange={(e) => setPackageId(e.target.value)} className={inputCls}>
          <option value="">-- Chọn gói --</option>
          {packages.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Field>
      {isPt && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:order-last md:col-span-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="fixedSchedule" checked={fixed} onChange={(e) => setFixed(e.target.checked)} className="h-4 w-4 accent-brand-600" />
            Chốt lịch PT cố định theo giờ của học viên
          </label>
          {fixed ? (
            <PtSlotPicker trainers={trainers} search={search} initial={initial?.pattern} />
          ) : (
            <Field label="Huấn luyện viên (bắt buộc với gói PT)">
              <select name="trainerId" className={inputCls}>
                <option value="">-- Chọn HLV --</option>
                {trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select>
            </Field>
          )}
        </div>
      )}
    </>
  );
}
