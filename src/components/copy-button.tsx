"use client";

import { useState } from "react";

/** Sao chép nội dung để dán vào Zalo, SMS. Trình duyệt chỉ cho dùng Clipboard API trên HTTPS nên có cách dự phòng cho mạng nội bộ http. */
export function CopyButton({ text, label = "Sao chép tin nhắn" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  async function copy() {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(text);
      else {
        const el = document.createElement("textarea");
        el.value = text;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.append(el);
        el.select();
        const ok = document.execCommand("copy");
        el.remove();
        if (!ok) throw new Error("copy");
      }
      setState("ok");
    } catch {
      setState("fail");
    }
  }
  return (
    <button type="button" onClick={copy} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
      {state === "ok" ? "Đã sao chép" : state === "fail" ? "Không sao chép được, hãy bôi đen để chép" : label}
    </button>
  );
}
