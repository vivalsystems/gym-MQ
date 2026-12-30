"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { checkInAction, type CheckInState } from "./actions";
import { QrCamera } from "./qr-camera";

const fmt = (d: Date) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

const step = "rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700";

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
      {state.error && <div data-testid="ket-qua" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">⛔ {state.error}{state.next && <div className="mt-3"><Link href={state.next.href} className={`inline-block ${step}`}>{state.next.label}</Link></div>}</div>}
      {state.result && (
        <div data-testid="ket-qua" className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
          <div className="text-lg font-semibold text-green-800">✅ Mời vào: {state.result.memberName} ({state.result.memberCode})</div>
          <div className="mt-1 text-sm text-slate-700">
            {state.result.packageName} · hết hạn {fmt(new Date(state.result.endDate))}
            {state.result.ptRemaining !== null && ` · còn ${state.result.ptRemaining} buổi PT`}
          </div>
          {state.result.warnings.map((w) => (
            <div key={w} className="mt-2 rounded bg-amber-100 px-2 py-1 text-sm text-amber-800">⚠️ {w}</div>
          ))}
          {(state.result.debt > 0 || state.result.expiring) && (
            <div data-testid="buoc-tiep" className="mt-3 flex flex-wrap gap-2">
              {state.result.debt > 0 && <Link href={`/subscriptions/${state.result.subscriptionId}#thu-tien`} className={step}>Thu tiền</Link>}
              {state.result.expiring && <Link href={`/subscriptions/new?memberId=${state.result.memberId}`} className={step}>Gia hạn gói</Link>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
