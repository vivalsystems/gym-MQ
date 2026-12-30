import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { FitNote, PtRequestThread } from "@/components/pt-request-thread";
import { PtSlotPicker } from "@/components/pt-slot-picker";
import { Card, Field, inputCls } from "@/components/ui";
import { addDays, toDateInput, today, TZ } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { requireMemberPage } from "@/lib/member-auth";
import { describePattern, subPattern } from "@/lib/pt-pattern";
import { memberPtView, NOTE_MAX, requestFit, requestPattern } from "@/lib/services/pt-request";
import { syncSubscriptionStatuses } from "@/lib/services/subscription";
import { getNumber } from "@/lib/settings";
import { absenceAction, memberAcceptAction, memberCounterAction, memberNoteAction, memberSlotSearch, submitAction, withdrawAction } from "./actions";

const weekday = (d: Date) => new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, weekday: "long" }).format(d);
const sum = "cursor-pointer text-sm font-medium text-blue-700";

export const metadata: Metadata = { title: "Lịch PT" };

/** SC30: lịch PT của hội viên, báo nghỉ (BR-35) và yêu cầu lịch tập (BR-34). */
export default async function MemberPtPage() {
  const m = await requireMemberPage();
  await syncSubscriptionStatuses();
  const now = new Date();
  const [{ subs, upcoming, charged, requests }, trainers, hours, chargeOn] = await Promise.all([
    memberPtView(m.id, now),
    db.employee.findMany({ where: { position: "TRAINER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
    getNumber("PT_ABSENCE_NOTICE_HOURS"),
    getNumber("PT_NO_SHOW_CHARGE").then((v) => v === 1),
  ]);
  const open = requests.filter((r) => r.openSubscriptionId !== null);
  const closed = requests.filter((r) => r.openSubscriptionId === null);
  const fits = new Map(await Promise.all(open.filter((r) => r.status === "OFFERED").map(async (r) => [r.id, await requestFit(r)] as const)));
  const tomorrow = toDateInput(addDays(today(), 1));
  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Lịch PT</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Báo nghỉ trước giờ tập ít nhất {hours} giờ thì không bị trừ buổi.{chargeOn && " Vắng không báo trước bị trừ 1 buổi."}
        </p>
      </div>

      {open.map((r) => {
        const fit = fits.get(r.id);
        return (
          <Card key={r.id} title="Yêu cầu lịch tập">
            <div data-testid="yeu-cau" className="space-y-4">
              <PtRequestThread r={r} viewer="MEMBER" />
              {fit && <FitNote fit={fit} />}
              {r.status === "OFFERED" && (
                <>
                  <ActionForm action={memberAcceptAction.bind(null, r.id, r.version)} submitLabel="Đồng ý giờ này" toast block><></></ActionForm>
                  <details>
                    <summary className={sum}>Gửi lại giờ khác</summary>
                    <ActionForm key={r.version} action={memberCounterAction.bind(null, r.id, r.version)} submitLabel="Gửi giờ khác" toast className="mt-3">
                      <PtSlotPicker trainers={trainers} search={memberSlotSearch.bind(null, r.subscriptionId)} initial={requestPattern(r)} trainerId={r.trainerId} fromDate={r.fromDate >= today() ? toDateInput(r.fromDate) : tomorrow} />
                      <Field label="Ghi chú"><input name="note" maxLength={NOTE_MAX} className={inputCls} /></Field>
                    </ActionForm>
                  </details>
                </>
              )}
              <details>
                <summary className={sum}>Gửi ghi chú</summary>
                <ActionForm action={memberNoteAction.bind(null, r.id)} submitLabel="Gửi" variant="secondary" resetOnSuccess className="mt-2">
                  <input name="note" aria-label="Nội dung ghi chú" maxLength={NOTE_MAX} className={inputCls} />
                </ActionForm>
              </details>
              <ActionForm action={withdrawAction.bind(null, r.id)} submitLabel="Rút yêu cầu" confirm="Rút yêu cầu này? Muốn xin lịch lại thì gửi yêu cầu mới." toast variant="secondary" inline><></></ActionForm>
            </div>
          </Card>
        );
      })}

      {subs.length === 0 && <Card><p className="text-sm text-slate-500">Chưa có gói PT đang hiệu lực. <Link href="/hoi-vien/lien-he" className="font-medium text-blue-700 underline">Nhắn phòng gym</Link> để hỏi về gói PT.</p></Card>}
      {subs.map((s) => {
        const pattern = subPattern(s);
        const waiting = open.some((r) => r.subscriptionId === s.id);
        return (
          <Card key={s.id} title={s.packageName}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-500">Lịch cố định</dt><dd className="text-right">{pattern ? describePattern(pattern) : "Chưa có"}</dd>
              <dt className="text-slate-500">HLV</dt><dd className="text-right">{s.trainer?.fullName}</dd>
              <dt className="text-slate-500">Còn lại</dt><dd className="text-right">{(s.sessionsTotal ?? 0) - s.sessionsUsed}/{s.sessionsTotal} buổi, đến {fmtDate(s.endDate)}</dd>
            </dl>
            {!waiting && (
              <details className="mt-3 border-t border-slate-100 pt-3" open={!pattern}>
                <summary className={sum}>{pattern ? "Xin đổi khung giờ" : "Xin lịch tập cố định"}</summary>
                <ActionForm action={submitAction.bind(null, s.id)} submitLabel="Gửi yêu cầu" toast className="mt-3">
                  <PtSlotPicker trainers={trainers} search={memberSlotSearch.bind(null, s.id)} initial={pattern} trainerId={s.trainerId} fromDate={s.startDate > today() ? toDateInput(s.startDate) : tomorrow} />
                  <Field label="Ghi chú"><input name="note" maxLength={NOTE_MAX} placeholder="Ví dụ: thứ 6 có thể trễ 15 phút" className={inputCls} /></Field>
                </ActionForm>
              </details>
            )}
          </Card>
        );
      })}

      <Card title="Buổi sắp tới">
        {upcoming.length === 0 && <p className="text-sm text-slate-500">Chưa có buổi PT nào được xếp.</p>}
        <ul className="divide-y divide-slate-100">
          {upcoming.map((p) => (
            <li key={p.id} data-testid="buoi-pt" className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <div>
                <div className="font-medium tabular-nums"><span className="inline-block first-letter:uppercase">{weekday(p.startAt)}</span> {fmtDate(p.startAt)}, {fmtTime(p.startAt)}</div>
                <div className="text-sm text-slate-500">{p.trainer.fullName} · {p.durationMin} phút{p.note === "Buổi bù" ? " · buổi bù" : ""}</div>
              </div>
              {p.startAt.getTime() - now.getTime() >= hours * 3_600_000 && (
                <ActionForm action={absenceAction.bind(null, p.id)} submitLabel="Báo nghỉ" toast variant="secondary" confirm={`Báo nghỉ buổi ${fmtDateTime(p.startAt)}?`} inline><></></ActionForm>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {charged.length > 0 && (
        <Card title="Buổi vắng bị trừ (30 ngày qua)">
          <ul className="space-y-1 text-sm">{charged.map((p) => <li key={p.id}>{fmtDateTime(p.startAt)} · {p.trainer.fullName}</li>)}</ul>
        </Card>
      )}
      {closed.length > 0 && (
        <Card title="Yêu cầu đã đóng">
          <div className="space-y-3">
            {closed.map((r) => (
              <details key={r.id}>
                <summary className="cursor-pointer text-sm">Yêu cầu ngày {fmtDate(r.createdAt)}</summary>
                <div className="mt-3"><PtRequestThread r={r} viewer="MEMBER" /></div>
              </details>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
