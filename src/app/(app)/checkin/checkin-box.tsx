"use client";

import { startTransition, useActionState } from "react";
import { checkInAction, type CheckInState } from "./actions";
import { QrCamera } from "./qr-camera";

const fmt = (d: Date) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

export function CheckInBox() {
  const [state, action, pending] = useActionState<CheckInState, FormData>(checkInAction, {});
  return (
    <div>
      <form action={action} className="flex gap-2">
        <input
          key={state.at}
          name="keyword"
          autoFocus
          placeholder="Quét mã QR, nhập mã hội viên (HV0001) hoặc số điện thoại"
          className="flex-1 rounded-md border border-slate-300 px-3 py-2.5 text-lg focus:border-blue-500 focus:outline-none"
        />
        <button disabled={pending} className="rounded-md bg-green-600 px-5 text-white hover:bg-green-700 disabled:opacity-50">
          {pending ? "..." : "Check-in"}
        </button>
      </form>
      <QrCamera
        onToken={(token) => {
          const fd = new FormData();
          fd.set("keyword", token);
          startTransition(() => action(fd));
        }}
      />
      {state.error && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">⛔ {state.error}</div>}
      {state.result && (
        <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
          <div className="text-lg font-semibold text-green-800">✅ Mời vào: {state.result.memberName} ({state.result.memberCode})</div>
          <div className="mt-1 text-sm text-slate-700">
            {state.result.packageName} · hết hạn {fmt(new Date(state.result.endDate))}
            {state.result.ptRemaining !== null && ` · còn ${state.result.ptRemaining} buổi PT`}
          </div>
          {state.result.warnings.map((w) => (
            <div key={w} className="mt-2 rounded bg-amber-100 px-2 py-1 text-sm text-amber-800">⚠️ {w}</div>
          ))}
        </div>
      )}
    </div>
  );
}
