"use client";

import { useState } from "react";
import { PackagePicker } from "@/components/package-picker";
import { PtSlotPicker, type SlotSearch } from "@/components/pt-slot-picker";
import { Field, inputCls } from "@/components/ui";
import type { PtPattern } from "@/lib/pt-pattern";
import type { PackageOption } from "@/lib/services/packages";

type Pkg = { id: number; label: string; type: string };
type PtProps = { trainers: { id: number; fullName: string }[]; search: (fd: FormData) => Promise<SlotSearch> };

/** Ô chọn gói; gói PT thì hiện thêm phần chọn HLV và khung giờ cố định (BR-33). */
export function PackageFields({ packages, trainers, search }: { packages: Pkg[] } & PtProps) {
  const [packageId, setPackageId] = useState("");
  const isPt = packages.find((p) => String(p.id) === packageId)?.type === "PT";
  return (
    <>
      <Field label="Gói tập *">
        <select name="packageId" value={packageId} onChange={(e) => setPackageId(e.target.value)} className={inputCls}>
          <option value="">-- Chọn gói --</option>
          {packages.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Field>
      {isPt && <PtFields trainers={trainers} search={search} />}
    </>
  );
}

/** Các gói lễ tân chốt khi duyệt đăng ký trực tuyến (BR-36): chọn sẵn gói và khung giờ khách đã gửi, sửa được. */
export function RegistrationPackages({ packages, initial, trainers, search }: { packages: PackageOption[]; initial: { packageIds: number[]; pattern: PtPattern } } & PtProps) {
  const [ids, setIds] = useState(() => initial.packageIds.filter((id) => packages.some((p) => p.id === id)));
  const pt = packages.find((p) => p.type === "PT" && ids.includes(p.id));
  return (
    <>
      <div className="md:col-span-2"><PackagePicker packages={packages} value={ids} onChange={setIds} legend="Gói chốt với khách *" /></div>
      {pt && <PtFields key={pt.id} trainers={trainers} search={search} initial={initial.pattern} />}
      {/* Gói dùng khi bấm "Kiểm tra HLV rảnh" */}
      {pt && <input type="hidden" name="packageId" value={pt.id} />}
    </>
  );
}

/** HLV và khung giờ cố định của gói PT. */
function PtFields({ trainers, search, initial }: PtProps & { initial?: PtPattern }) {
  const [fixed, setFixed] = useState(true);
  return (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:order-last md:col-span-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="fixedSchedule" checked={fixed} onChange={(e) => setFixed(e.target.checked)} className="h-4 w-4 accent-brand-600" />
            Chốt lịch PT cố định theo giờ của học viên
          </label>
          {fixed ? (
            <PtSlotPicker trainers={trainers} search={search} initial={initial} />
          ) : (
            <Field label="Huấn luyện viên (bắt buộc với gói PT)">
              <select name="trainerId" className={inputCls}>
                <option value="">-- Chọn HLV --</option>
                {trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select>
            </Field>
          )}
        </div>
  );
}
