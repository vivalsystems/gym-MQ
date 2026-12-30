"use client";

import { useState } from "react";
import { PackagePicker } from "@/components/package-picker";
import { PtSlotPicker, type SlotSearch } from "@/components/pt-slot-picker";
import { Field, inputCls } from "@/components/ui";
import { parseDateInput } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { ownedBy, startAfterHeld, type HeldSub } from "@/lib/package-access";
import type { PtPattern } from "@/lib/pt-pattern";
import type { PackageOption } from "@/lib/services/packages";

type Pkg = { id: number; label: string; type: string };
type PtProps = { trainers: { id: number; fullName: string }[]; search: (fd: FormData) => Promise<SlotSearch> };

/** Ô chọn gói; gói PT thì hiện thêm phần chọn HLV và khung giờ cố định (BR-33). */
export function PackageFields({ packages, initialId = "", trainers, search }: { packages: Pkg[]; initialId?: string } & PtProps) {
  const [packageId, setPackageId] = useState(() => (packages.some((p) => String(p.id) === initialId) ? initialId : ""));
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

/** Các gói lễ tân chốt khi duyệt đăng ký trực tuyến (BR-36): chọn sẵn gói và khung giờ khách đã gửi, sửa được. `existing`: thêm gói vào hồ sơ đang có, gói khách đã có sẵn quyền thì không chọn sẵn. */
export function RegistrationPackages({ packages, initial, existing, trainers, search }: { packages: PackageOption[]; initial: { packageIds: number[]; pattern: PtPattern; startDate: string }; existing?: { id: number; held: HeldSub[] } } & PtProps) {
  const asked = packages.filter((p) => initial.packageIds.includes(p.id));
  const [ids, setIds] = useState(() => asked.filter((p) => !existing || !ownedBy(p, parseDateInput(initial.startDate), existing.held)).map((p) => p.id));
  const [startDate, setStartDate] = useState(initial.startDate);
  const pt = packages.find((p) => p.type === "PT" && ids.includes(p.id));
  return (
    <>
      <div className="md:col-span-2"><PackagePicker packages={packages} value={ids} onChange={setIds} legend="Gói chốt với khách *" /></div>
      {pt && <PtFields key={pt.id} trainers={trainers} search={search} initial={initial.pattern} />}
      {/* Gói dùng khi bấm "Kiểm tra HLV rảnh" */}
      {pt && <input type="hidden" name="packageId" value={pt.id} />}
      {pt && existing && <input type="hidden" name="memberId" value={existing.id} />}
      <Field label="Ngày bắt đầu *"><input type="date" name="startDate" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} /></Field>
      {existing && startDate && <StartNotes packages={packages.filter((p) => ids.includes(p.id))} skipped={asked.filter((p) => !ids.includes(p.id))} wanted={parseDateInput(startDate)} held={existing.held} />}
    </>
  );
}

/** Thêm gói vào hồ sơ đang có: từng gói bắt đầu ngày nào, vì sao. Cùng phép tính với lúc duyệt. */
function StartNotes({ packages, skipped, wanted, held }: { packages: PackageOption[]; skipped: PackageOption[]; wanted: Date; held: HeldSub[] }) {
  const owned = skipped.flatMap((p) => { const by = ownedBy(p, wanted, held); return by ? [{ p, by }] : []; });
  if (packages.length === 0 && owned.length === 0) return null;
  return (
    <div data-testid="ngay-goi" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 md:col-span-2">
      {owned.length > 0 && (
        <ul data-testid="da-co-quyen" className="space-y-1.5 text-amber-800">
          {owned.map(({ p, by }) => (
            <li key={p.id}><b className="font-medium">{p.name}</b>: không tích vì khách đang có sẵn quyền này đến {fmtDate(by.endDate)}, nhờ {by.packageName} ({by.code}). Khách muốn mua trước thì tích lại, gói bắt đầu từ {fmtDate(startAfterHeld(p, wanted, held).startDate)}.</li>
          ))}
        </ul>
      )}
      {packages.length === 0 && (
        <p className="mt-2 text-slate-900"><b className="font-medium">Chưa có gói nào để duyệt.</b> Gọi báo khách đang có sẵn quyền. Khách muốn mua trước hoặc đổi gói thì tích gói rồi duyệt; khách không mua nữa thì mở Từ chối bên dưới để đóng đăng ký.</p>
      )}
      {packages.length > 0 && <div className={`font-medium text-slate-900 ${owned.length ? "mt-2" : ""}`}>Ngày bắt đầu từng gói</div>}
      <ul className="mt-1 space-y-1.5">
        {packages.map((p) => {
          const { startDate, after } = startAfterHeld(p, wanted, held);
          const oldPt = p.type === "PT" ? held.find((h) => h.packageType === "PT" && h.sessionsLeft) : undefined;
          return (
            <li key={p.id}>
              <b className="font-medium">{p.name}</b>: từ {fmtDate(startDate)}
              {after && <span className="block text-amber-800">{after.packageName} ({after.code}) đã gồm quyền này đến {fmtDate(after.endDate)}, nên gói mới nối tiếp. Khách không cần mua trước thì bỏ tích gói này.</span>}
              {oldPt && <span className="block text-amber-800">{oldPt.packageName} ({oldPt.code}) còn {oldPt.sessionsLeft} buổi. Lịch gói mới tự tránh các buổi đã xếp.</span>}
            </li>
          );
        })}
      </ul>
    </div>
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
