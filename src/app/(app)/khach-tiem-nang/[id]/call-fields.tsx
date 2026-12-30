"use client";

import { useState } from "react";
import { Field, inputCls } from "@/components/ui";
import { CALL_RESULTS, CALL_RESULT_LABEL, type CallResult } from "@/lib/constants";

const HINT: Partial<Record<CallResult, string>> = {
  AGREED: "Khách chuyển sang danh sách chờ lập gói của lễ tân.",
  LOST: "Đóng khách này và xóa họ tên, số điện thoại, ghi chú. Không khôi phục được.",
};

/** Kết quả cuộc gọi; ô ngày hẹn chỉ hiện khi còn phải gọi lại. */
export function CallFields({ tomorrow, min }: { tomorrow: string; min: string }) {
  const [result, setResult] = useState<CallResult>("CALL_BACK");
  const again = result === "CALL_BACK" || result === "NO_ANSWER";
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Kết quả *</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CALL_RESULTS.map((r) => (
            <label key={r} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-center text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-brand-500 ${result === r ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
              <input type="radio" name="result" value={r} checked={result === r} onChange={() => setResult(r)} className="sr-only" />
              {CALL_RESULT_LABEL[r]}
            </label>
          ))}
        </div>
      </fieldset>
      {HINT[result] && <p className={`text-sm ${result === "LOST" ? "text-amber-800" : "text-slate-600"}`}>{HINT[result]}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {again && <Field label="Hẹn gọi lại ngày *"><input type="date" name="nextCallAt" min={min} defaultValue={tomorrow} required className={inputCls} /></Field>}
        <Field label={result === "LOST" ? "Lý do không mua *" : "Khách nói gì"}>
          <input name="note" required={result === "LOST"} placeholder={result === "LOST" ? "Ví dụ: giá cao, nhà xa (không ghi tên khách)" : ""} className={inputCls} />
        </Field>
      </div>
    </div>
  );
}
