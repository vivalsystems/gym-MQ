import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { StarInput, Stars } from "@/components/stars";
import { Card, Field, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireMemberPage } from "@/lib/member-auth";
import { COMMENT_MAX, ratableSessions, type RatableSession } from "@/lib/services/feedback";
import { getNumber } from "@/lib/settings";
import { feedbackAction } from "./actions";

export const metadata: Metadata = { title: "Đánh giá buổi tập" };

function FeedbackForm({ s }: { s: RatableSession }) {
  return (
    <ActionForm action={feedbackAction.bind(null, s.kind, s.id)} submitLabel={s.feedback ? "Lưu đánh giá" : "Gửi đánh giá"} toast block>
      <StarInput name="sessionRating" label={s.kind === "CLASS" ? "Lớp học" : "Buổi tập"} defaultValue={s.feedback?.sessionRating} />
      <StarInput name="trainerRating" label={`Người dạy: ${s.trainerName}`} defaultValue={s.feedback?.trainerRating} />
      <Field label="Nhận xét (không bắt buộc)">
        <textarea name="comment" rows={3} maxLength={COMMENT_MAX} defaultValue={s.feedback?.comment ?? ""} className={inputCls} />
      </Field>
    </ActionForm>
  );
}

const Heading = ({ s }: { s: RatableSession }) => (
  <div>
    <h2 className="font-semibold">{s.title}</h2>
    <p className="text-sm text-slate-500">{fmtDateTime(s.startAt)} · {s.trainerName}</p>
  </div>
);

/** SC36: hội viên chấm buổi tập và người dạy sau khi tập (BR-40). */
export default async function MemberFeedbackPage() {
  const m = await requireMemberPage();
  const [sessions, days] = await Promise.all([ratableSessions(m.id), getNumber("FEEDBACK_WINDOW_DAYS")]);
  const todo = sessions.filter((s) => !s.feedback);
  const done = sessions.filter((s) => s.feedback);
  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Đánh giá buổi tập</h1>
        <p className="mt-0.5 text-sm text-slate-500">Gửi hoặc sửa trong {days} ngày sau buổi tập. Quản lý phòng gym xem được tên anh/chị; người dạy chỉ thấy điểm chung và nhận xét không ghi tên.</p>
      </div>
      {todo.length === 0 && <Card><p className="text-sm text-slate-500">Không có buổi tập nào đang chờ đánh giá. Buổi tập hiện ở đây sau khi phòng gym điểm danh.</p></Card>}
      {todo.map((s) => (
        <section key={`${s.kind}${s.id}`} data-testid="cho-danh-gia" className="space-y-3 rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
          <Heading s={s} />
          <FeedbackForm s={s} />
        </section>
      ))}
      {done.length > 0 && <h2 className="pt-2 text-sm font-semibold text-slate-600">Đã đánh giá</h2>}
      {done.map((s) => (
        <section key={`${s.kind}${s.id}`} data-testid="da-danh-gia" className="space-y-3 rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
          <Heading s={s} />
          <div className="space-y-1 text-sm">
            <div className="flex justify-between gap-3">{s.kind === "CLASS" ? "Lớp học" : "Buổi tập"} <Stars value={s.feedback!.sessionRating} /></div>
            <div className="flex justify-between gap-3">Người dạy <Stars value={s.feedback!.trainerRating} /></div>
            {s.feedback!.comment && <p className="pt-1 break-words whitespace-pre-line text-slate-600">{s.feedback!.comment}</p>}
          </div>
          <details>
            <summary className="cursor-pointer text-sm font-medium text-brand-700">Sửa đánh giá</summary>
            <div className="mt-3"><FeedbackForm s={s} /></div>
          </details>
        </section>
      ))}
    </>
  );
}
