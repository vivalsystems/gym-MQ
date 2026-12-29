import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { addDays, toDateInput, today } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { NOTE_MAX, requestFit, requestPattern, staffRequests } from "@/lib/services/pt-request";
import { ActionForm } from "@/components/action-form";
import { FitNote, PtRequestThread } from "@/components/pt-request-thread";
import { PtSlotPicker } from "@/components/pt-slot-picker";
import { Card, Field, PageHeader, inputCls } from "@/components/ui";
import { subSlotSearch } from "../subscriptions/actions";
import { acceptAction, counterAction, noteAction, rejectAction } from "./actions";

const sum = "cursor-pointer text-sm font-medium text-blue-700";

export const metadata: Metadata = { title: "Yêu cầu lịch tập" };

/** SC29: lễ tân trả lời yêu cầu lịch tập của hội viên (BR-34). */
export default async function PtRequestsPage() {
  await requirePageRole(ACTION_ROLES.ptSchedule);
  const [{ open, closed }, trainers] = await Promise.all([
    staffRequests(),
    db.employee.findMany({ where: { position: "TRAINER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
  ]);
  // Mỗi yêu cầu đang chờ một lượt kiểm tra lịch; số yêu cầu mở cùng lúc nhỏ (mỗi gói PT tối đa một)
  const fits = new Map(await Promise.all(open.filter((r) => r.status === "PENDING").map(async (r) => [r.id, await requestFit(r)] as const)));
  const tomorrow = toDateInput(addDays(today(), 1));
  return (
    <div>
      <PageHeader title="Yêu cầu lịch tập" subtitle="Hội viên xin khung giờ PT trên cổng hội viên. Đồng ý thì hệ thống tự xếp đủ buổi." />
      {open.length === 0 && <Card><p className="text-sm text-slate-500">Không có yêu cầu nào đang mở.</p></Card>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {open.map((r) => {
          const fit = fits.get(r.id);
          return (
            <section key={r.id} id={`yc-${r.id}`} data-testid="yeu-cau" className="space-y-4 rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
              <div className="text-sm">
                <Link href={`/subscriptions/${r.subscriptionId}`} className="text-base font-semibold text-blue-700 hover:underline">{r.member.fullName}</Link>
                <span className="text-slate-500"> · {r.member.code} · {r.member.phone}</span>
                <div className="text-slate-500">{r.subscription.packageName}, còn {(r.subscription.sessionsTotal ?? 0) - r.subscription.sessionsUsed} buổi, hết hạn {fmtDate(r.subscription.endDate)}</div>
              </div>
              <PtRequestThread r={r} viewer="STAFF" />
              {fit && <FitNote fit={fit} />}
              {r.status === "PENDING" && (
                <>
                  <ActionForm action={acceptAction.bind(null, r.id, r.version)} submitLabel="Đồng ý và xếp lịch" toast>{null}</ActionForm>
                  <details>
                    <summary className={sum}>Đề nghị giờ khác</summary>
                    <ActionForm key={r.version} action={counterAction.bind(null, r.id, r.version)} submitLabel="Gửi đề nghị" toast className="mt-3">
                      <PtSlotPicker trainers={trainers} search={subSlotSearch.bind(null, r.subscriptionId)} initial={requestPattern(r)} trainerId={r.trainerId} fromDate={r.fromDate >= today() ? toDateInput(r.fromDate) : tomorrow} />
                      <Field label="Ghi chú"><input name="note" maxLength={NOTE_MAX} className={inputCls} /></Field>
                    </ActionForm>
                  </details>
                </>
              )}
              <details>
                <summary className={sum}>Gửi ghi chú</summary>
                <ActionForm action={noteAction.bind(null, r.id)} submitLabel="Gửi" variant="secondary" resetOnSuccess className="mt-2">
                  <input name="note" aria-label="Nội dung ghi chú" maxLength={NOTE_MAX} className={inputCls} />
                </ActionForm>
              </details>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-red-600">Từ chối</summary>
                <ActionForm action={rejectAction.bind(null, r.id)} submitLabel="Xác nhận từ chối" toast variant="danger" className="mt-2">
                  <input name="note" aria-label="Lý do từ chối" placeholder="Lý do từ chối" maxLength={NOTE_MAX} className={inputCls} />
                </ActionForm>
              </details>
            </section>
          );
        })}
      </div>
      {closed.length > 0 && (
        <Card title="Đã đóng gần đây" className="mt-4">
          <ul className="divide-y divide-slate-100">
            {closed.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                <details>
                  <summary className="cursor-pointer text-sm">{r.member.fullName} · {fmtDate(r.updatedAt)}</summary>
                  <div className="mt-3"><PtRequestThread r={r} viewer="STAFF" /></div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
