import { PT_REQUEST_STATUS_LABEL } from "@/lib/constants";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { describePattern } from "@/lib/pt-pattern";
import { requestPattern, type Side } from "@/lib/services/pt-request";
import { Badge } from "./ui";

type Turn = { id: number; at: Date; side: string; actorName: string; action: string; proposal: string | null; note: string | null };
export type RequestView = {
  id: number; status: string; weekdays: string; startTime: string; durationMin: number; fromDate: Date;
  trainer: { fullName: string }; turns: Turn[];
};

const VERB: Record<string, string> = { PROPOSE: "đề nghị", NOTE: "ghi chú", ACCEPT: "đồng ý", REJECT: "từ chối", WITHDRAW: "rút yêu cầu", CLOSE: "đóng yêu cầu" };

/** Phương án đang nằm trên bàn và các lượt trao đổi (BR-34). `viewer` quyết định lượt nào nằm bên phải. */
export function PtRequestThread({ r, viewer }: { r: RequestView; viewer: Side }) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-semibold">{describePattern(requestPattern(r))}</div>
          <div className="text-sm text-slate-500">HLV {r.trainer.fullName} · từ {fmtDate(r.fromDate)}</div>
        </div>
        <Badge status={r.status}>{PT_REQUEST_STATUS_LABEL[r.status]}</Badge>
      </div>
      <ol className="space-y-2">
        {r.turns.map((t) => (
          <li key={t.id} className={`w-fit max-w-[88%] rounded-lg px-3 py-2 text-sm ${t.side === viewer ? "ml-auto bg-brand-50" : "bg-slate-100"}`}>
            <div className="text-xs text-slate-500">
              {/* Hội viên chỉ thấy "Phòng gym", không thấy tên nhân viên */}
              {t.side === viewer ? "Bạn" : t.side === "STAFF" ? "Phòng gym" : t.actorName}
              {viewer === "STAFF" && t.side === "STAFF" ? ` (${t.actorName})` : ""} {VERB[t.action] ?? ""} · {fmtDateTime(t.at)}
            </div>
            {t.proposal && <div className="font-medium">{t.proposal}</div>}
            {t.note && <div className="whitespace-pre-line break-words">{t.note}</div>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function FitNote({ fit }: { fit: { free: boolean; text: string } }) {
  return <p role="status" className={`rounded-lg px-3 py-2 text-sm ${fit.free ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{fit.text}</p>;
}
