"use client";

import { useRef, useState, useTransition } from "react";
import { WEEKDAYS, WEEKDAY_SHORT, PT_DURATIONS, type PtPattern } from "@/lib/pt-pattern";
import { Field, btnSecondary, inputCls } from "./ui";

export type TrainerHint = { id: number; fullName: string; free: boolean; hint: string; detail: string | null };
export type SlotSearch = { error?: string | null; count?: number; trainers?: TrainerHint[]; otherTimes?: string[] };

const TIMES = Array.from({ length: 34 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/**
 * Chọn khung giờ PT cố định và HLV (BR-33). Đặt bên trong <ActionForm>; `search` nhận dữ liệu của cả form.
 * Sau khi kiểm tra, danh sách HLV chỉ còn người xếp được khung giờ đó; đổi khung giờ thì phải kiểm tra lại.
 */
export function PtSlotPicker({ trainers, search, initial, trainerId: initialTrainer, fromDate }: {
  trainers: { id: number; fullName: string }[];
  search: (fd: FormData) => Promise<SlotSearch>;
  initial?: PtPattern | null;
  trainerId?: number | null;
  /** Có giá trị thì hiện ô "Áp dụng từ ngày" */
  fromDate?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [startTime, setStartTime] = useState(initial?.startTime ?? "18:00");
  const [trainerId, setTrainerId] = useState(String(initialTrainer ?? ""));
  const [result, setResult] = useState<SlotSearch | null>(null);
  const [pending, start] = useTransition();
  const times = TIMES.includes(startTime) ? TIMES : [...TIMES, startTime].sort();

  function run(time = startTime) {
    const form = root.current?.closest("form");
    if (!form) return;
    const fd = new FormData(form);
    fd.set("startTime", time);
    start(async () => {
      const r = await search(fd);
      setResult(r);
      // HLV đang chọn không còn trong danh sách gợi ý thì bỏ chọn, tránh gửi nhầm
      if (r.trainers) setTrainerId((cur) => (r.trainers!.some((t) => String(t.id) === cur) ? cur : ""));
    });
  }
  const list: { id: number; fullName: string; hint?: string }[] = result?.trainers ?? trainers;
  const chosen = result?.trainers?.find((t) => String(t.id) === trainerId);

  return (
    <div ref={root} className="space-y-3">
      <div onChange={() => setResult(null)} className="space-y-3">
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-slate-700">Các thứ trong tuần</legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => (
              <label key={d} className="cursor-pointer">
                <input type="checkbox" name="weekdays" value={d} defaultChecked={initial?.weekdays.includes(d)} className="peer sr-only" />
                <span className="inline-flex h-9 min-w-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 shadow-sm peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:font-medium peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40">
                  {WEEKDAY_SHORT[d]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Giờ tập">
            <select name="startTime" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls}>
              {times.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Thời lượng">
            <select name="durationMin" defaultValue={initial?.durationMin ?? 60} className={inputCls}>
              {PT_DURATIONS.map((d) => <option key={d} value={d}>{d} phút</option>)}
            </select>
          </Field>
          {fromDate && <Field label="Áp dụng từ ngày" className="col-span-2"><input type="date" name="fromDate" defaultValue={fromDate} className={inputCls} /></Field>}
        </div>
      </div>
      <button type="button" onClick={() => run()} disabled={pending} className={`rounded-lg px-3.5 py-2 text-sm font-medium disabled:opacity-50 ${btnSecondary}`}>
        {pending ? "Đang kiểm tra..." : "Kiểm tra HLV rảnh"}
      </button>
      {result?.error && <p role="alert" className="text-sm text-red-600">{result.error}</p>}
      {result?.trainers?.length === 0 && <p role="status" className="text-sm text-amber-800">Không HLV nào rảnh khung giờ này. Chọn giờ khác.</p>}
      <Field label="Huấn luyện viên">
        <select name="trainerId" value={trainerId} onChange={(e) => setTrainerId(e.target.value)} className={inputCls}>
          <option value="">-- Chọn HLV --</option>
          {list.map((t) => <option key={t.id} value={t.id}>{t.fullName}{t.hint ? ` – ${t.hint}` : ""}</option>)}
        </select>
      </Field>
      {chosen && (
        <div role="status" className={`rounded-lg px-3 py-2 text-sm ${chosen.free ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
          {chosen.fullName}: {chosen.hint}.{chosen.detail && ` ${chosen.detail}`}
        </div>
      )}
      {!!result?.otherTimes?.length && !chosen?.free && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Giờ khác HLV này rảnh trọn khung:
          {result.otherTimes.map((t) => (
            <button key={t} type="button" onClick={() => { setStartTime(t); run(t); }} className={`rounded-lg px-2.5 py-1 font-medium ${btnSecondary}`}>{t}</button>
          ))}
        </div>
      )}
    </div>
  );
}
