import { fmtDateTime } from "@/lib/format";

type Message = { id: number; at: Date; side: string; actorName: string; body: string };

/** Các tin trong một cuộc trao đổi (BR-39). Hội viên chỉ thấy "Phòng gym", không thấy tên nhân viên. */
export function ContactMessages({ messages, viewer }: { messages: Message[]; viewer: "MEMBER" | "STAFF" }) {
  return (
    <ol className="space-y-2">
      {messages.map((m) => (
        <li key={m.id} className={`w-fit max-w-[88%] rounded-lg px-3 py-2 text-sm ${m.side === viewer ? "ml-auto bg-brand-50" : "bg-slate-100"}`}>
          <div className="text-xs text-slate-500">
            {m.side === "MEMBER" ? (viewer === "MEMBER" ? "Anh/chị" : m.actorName) : viewer === "STAFF" ? `Phòng gym (${m.actorName})` : "Phòng gym"} · {fmtDateTime(m.at)}
          </div>
          <div className="break-words whitespace-pre-line">{m.body}</div>
        </li>
      ))}
    </ol>
  );
}
