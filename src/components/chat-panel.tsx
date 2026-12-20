"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { askAssistant } from "@/app/(app)/assistant/actions";

type Msg = { role: "user" | "assistant"; text: string; mode?: "ai" | "offline"; note?: string };

const SUGGESTIONS = ["Hôm nay thế nào?", "Lịch lớp ngày mai", "Gói nào sắp hết hạn?", "Doanh thu tháng này", "Hoa hồng của tôi tháng này", "Cách bảo lưu gói"];

/** Khung chat trợ lý ảo, dùng cho trang /assistant và nút chat nổi. */
export function ChatPanel({ compact = false }: { compact?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "assistant", text: "Xin chào! Tôi là trợ lý GymApp. Bạn có thể hỏi về hội viên, lịch lớp, gói tập, công nợ, doanh thu hoặc cách thao tác." },
  ]);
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
      const r = await askAssistant(history, q);
      setMsgs((m) => [...m, { role: "assistant", text: r.text, mode: r.mode, note: r.note }]);
    });
  }

  return (
    <div className={`flex flex-col ${compact ? "h-[28rem]" : "h-[calc(100vh-14rem)] min-h-[24rem]"}`} data-testid="chat-panel">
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
                  {m.mode === "ai" ? "AI (Gemini)" : "Offline"}
                  {m.note ? ` · ${m.note}` : ""}
                </div>
              )}
            </div>
          </div>
        ))}
        {pending && <div className="text-xs text-slate-400">Trợ lý đang trả lời…</div>}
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

/** Nút chat nổi góc phải dưới, mở khung chat thu gọn. */
export function ChatWidget() {
  const [open, setOpen] = useState(false);
  if (usePathname() === "/assistant") return null;
  return (
    <div className="fixed bottom-4 right-4 z-40 print:hidden">
      {open && (
        <div className="mb-3 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between bg-brand-600 px-3 py-2 text-sm font-semibold text-white">
            Trợ lý GymApp
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="text-lg leading-none">×</button>
          </div>
          <ChatPanel compact />
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Mở trợ lý"
        className="ml-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg hover:bg-brand-700"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6" aria-hidden>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </button>
    </div>
  );
}
