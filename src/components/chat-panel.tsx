"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { askConsultant } from "@/app/tu-van/actions";

type Msg = { role: "user" | "assistant"; text: string; mode?: "ai" | "offline" | "local"; note?: string };

const SUGGESTIONS = ["Bảng giá gói tập", "Lịch lớp ngày mai", "Giờ mở cửa", "Đăng ký thế nào?", "Tra cứu gói của tôi"];
const MODE_LABEL = { ai: "AI (Gemini)", offline: "Trả lời tự động", local: "Tra cứu nội bộ, không gửi AI" } as const;

/** Khung chat tư vấn khách hàng (trang công khai /tu-van). */
export function ChatPanel({ greeting }: { greeting: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", text: greeting }]);
  const [input, setInput] = useState("");
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, pending]);

  function send(text: string) {
    const q = text.trim();
    if (!q || pending) return;
    const history = msgs.slice(1).map(({ role, text }) => ({ role, text }));
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setInput("");
    start(async () => {
      const r = await askConsultant(history, q);
      setMsgs((m) => [...m, { role: "assistant", text: r.text, mode: r.mode, note: r.note }]);
    });
  }

  return (
    <div className="flex h-[calc(100vh-16rem)] min-h-[26rem] flex-col" data-testid="chat-panel">
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${
                m.role === "user" ? "rounded-br-sm bg-brand-600 text-white" : "rounded-bl-sm bg-slate-100 text-slate-800"
              }`}
              data-role={m.role}
            >
              {m.text}
              {m.mode && (
                <div className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                  {MODE_LABEL[m.mode]}
                  {m.note ? ` · ${m.note}` : ""}
                </div>
              )}
            </div>
          </div>
        ))}
        {pending && <div className="text-xs text-slate-400">Đang trả lời…</div>}
        <div ref={endRef} />
      </div>
      <div className="flex flex-wrap gap-1.5 border-t px-3 pt-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-600 hover:bg-slate-50">
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập câu hỏi…"
          maxLength={500}
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          aria-label="Câu hỏi cho trợ lý"
        />
        <button type="submit" disabled={pending || !input.trim()} className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          Gửi
        </button>
      </form>
    </div>
  );
}
