import { WEEKDAYS, WEEKDAY_SHORT } from "@/lib/pt-pattern";

/** Hàng nút chọn các thứ trong tuần; gửi lên dưới tên `weekdays` (đọc bằng patternFromForm). */
export function WeekdayPicker({ initial }: { initial?: number[] }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-slate-700">Các thứ trong tuần</legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAYS.map((d) => (
          <label key={d} className="cursor-pointer">
            <input type="checkbox" name="weekdays" value={d} defaultChecked={initial?.includes(d)} className="peer sr-only" />
            <span className="inline-flex h-9 min-w-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 shadow-sm peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:font-medium peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40">
              {WEEKDAY_SHORT[d]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
