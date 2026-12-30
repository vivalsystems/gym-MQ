"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";

const EVENT = "gymapp-thong-bao";
const SHOW_MS = 10_000;

/** Báo kết quả của thao tác mà nút vừa bấm sẽ biến mất khi trang tải lại (dòng đã xử lý, thẻ đã đóng). */
export function showToast(text: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));
}

/** Đặt một lần ở layout của khu nhân viên và cổng hội viên. */
export function Toaster({ className = "bottom-4" }: { className?: string }) {
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => setMsg({ text: (e as CustomEvent<string>).detail, n: ++n });
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [msg]);
  return (
    <div role="status" className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${className}`}>
      {msg && (
        <div data-testid="thong-bao" className="pointer-events-auto flex max-w-lg items-start gap-3 rounded-xl bg-emerald-700 py-2 pr-2 pl-4 text-sm text-white shadow-lg">
          <span className="py-1.5">{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} aria-label="Đóng thông báo" className="rounded-md p-2 hover:bg-white/15"><Icon name="x" className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
