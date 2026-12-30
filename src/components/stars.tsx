import { Icon } from "./icons";

const MEANING = ["", "Rất tệ", "Chưa tốt", "Tạm được", "Tốt", "Rất tốt"];
const POINTS = [1, 2, 3, 4, 5];

/** Hiện điểm 1–5 bằng sao, chỉ đọc. */
export function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} trên 5 sao`} className="inline-flex gap-0.5 align-middle">
      {POINTS.map((n) => <Icon key={n} name="star" className={`h-4 w-4 ${n <= value ? "fill-amber-400 text-amber-500" : "text-slate-300"}`} />)}
    </span>
  );
}

/** Ô chấm sao: năm nút chọn chuẩn của trình duyệt nên dùng được bằng bàn phím và trình đọc màn hình. Tô màu bằng CSS. */
export function StarInput({ name, label, defaultValue }: { name: string; label: string; defaultValue?: number }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700">{label}</legend>
      <div className="mt-1 flex">
        {POINTS.map((n) => (
          // Sao sáng khi chính nó, hoặc một sao đứng sau nó, đang được chọn
          <label key={n} title={MEANING[n]} className="group cursor-pointer rounded-md p-1.5 text-slate-300 has-checked:text-amber-500 has-focus-visible:ring-2 has-focus-visible:ring-brand-500 has-[~label>input:checked]:text-amber-500">
            <input type="radio" name={name} value={n} defaultChecked={n === defaultValue} className="sr-only" />
            <span className="sr-only">{n} sao, {MEANING[n]}</span>
            <Icon name="star" className="h-8 w-8 group-has-checked:fill-amber-400 group-has-[~label>input:checked]:fill-amber-400" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
