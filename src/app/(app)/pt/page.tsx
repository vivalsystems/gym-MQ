import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { addDays, parseDateInput, toDateInput, today } from "@/lib/dates";
import { fmtDate, fmtTime } from "@/lib/format";
import { SESSION_STATUS_LABEL } from "@/lib/constants";
import { ACTION_ROLES, canAccess } from "@/lib/permissions";
import { pendingRequestCount } from "@/lib/services/pt-request";
import { getNumber } from "@/lib/settings";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, FilterBar, PageHeader, Table, inputCls, td } from "@/components/ui";
import { describePattern, subPattern } from "@/lib/pt-pattern";
import { ptStatusAction } from "./actions";

const pat = (s: Parameters<typeof subPattern>[0]) => { const p = subPattern(s); return p ? describePattern(p) : "—"; };

export const metadata: Metadata = { title: "Lịch PT" };

export default async function PtPage({ searchParams }: PageProps<"/pt">) {
  const session = await requireSession();
  const sp = await searchParams;
  const fromS = typeof sp.from === "string" && sp.from ? sp.from : toDateInput(addDays(today(), -1));
  const days = 7;
  const from = parseDateInput(fromS);
  const isTrainer = session.role === "TRAINER";
  const canSubstitute = (ACTION_ROLES.trainerSubstitute as readonly string[]).includes(session.role);
  const now = new Date();
  const trainerId = isTrainer ? (session.employeeId ?? -1) : typeof sp.trainer === "string" && sp.trainer ? Number(sp.trainer) : undefined;
  const canNegotiate = canAccess(session.role, "/yeu-cau-lich");
  const [list, trainers, ptSubs, noticeHours, charge, waiting] = await Promise.all([
    db.ptSession.findMany({
      where: { startAt: { gte: from, lt: addDays(from, days) }, trainerId },
      include: { member: true, trainer: true, originalTrainer: true, subscription: true },
      orderBy: { startAt: "asc" },
    }),
    db.employee.findMany({ where: { position: "TRAINER" } }),
    db.subscription.findMany({
      where: { status: "ACTIVE", package: { type: "PT" }, trainerId },
      include: { member: true, trainer: true },
      orderBy: { endDate: "asc" },
    }),
    getNumber("PT_ABSENCE_NOTICE_HOURS"),
    getNumber("PT_NO_SHOW_CHARGE").then((v) => v === 1),
    canNegotiate ? pendingRequestCount() : 0,
  ]);
  return (
    <div>
      <PageHeader title="Lịch PT 1-1" subtitle={`${fmtDate(from)} – ${fmtDate(addDays(from, days - 1))}. Tới giờ tập thì buổi có nút "Hoàn thành": bấm để trừ buổi và tính hoa hồng PT. Vắng không báo trước ${noticeHours} giờ: ${charge ? "trừ 1 buổi" : "không trừ buổi"}.`} />
      {waiting > 0 && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Có {waiting} yêu cầu lịch tập của hội viên đang chờ trả lời. <Link href="/yeu-cau-lich" className="font-medium underline">Xem yêu cầu</Link></p>
      )}
      <Card>
        <FilterBar>
          <Field label="Từ ngày"><input type="date" name="from" defaultValue={fromS} className={inputCls} /></Field>
          {!isTrainer && (
            <Field label="HLV">
              <select name="trainer" defaultValue={typeof sp.trainer === "string" ? sp.trainer : ""} className={inputCls}>
                <option value="">Tất cả</option>
                {trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select>
            </Field>
          )}
        </FilterBar>
        <Table head={["Ngày", "Giờ", "Hội viên", ...(isTrainer ? [] : ["HLV"]), "Buổi", "Trạng thái", "Thao tác"]} empty={list.length === 0}>
          {list.map((p) => (
            <tr key={p.id}>
              <td className={td}>{fmtDate(p.startAt)}</td>
              <td className={td}>{fmtTime(p.startAt)} ({p.durationMin}′)</td>
              <td className={td}><Link href={`/subscriptions/${p.subscriptionId}`} className="text-blue-700 hover:underline">{p.member.fullName}</Link>{isTrainer && p.originalTrainer && <span className="block text-xs text-amber-700">dạy thay cho {p.originalTrainer.fullName}</span>}</td>
              {!isTrainer && <td className={td}>{p.trainer.fullName}{p.originalTrainer && <span className="block text-xs text-amber-700">dạy thay cho {p.originalTrainer.fullName}</span>}</td>}
              <td className={td}>{p.subscription.sessionsUsed}/{p.subscription.sessionsTotal}</td>
              <td className={td}><Badge status={p.status}>{SESSION_STATUS_LABEL[p.status]}</Badge>{p.noShowCharged && <span className="block text-xs text-slate-500">trừ 1 buổi</span>}</td>
              <td className={td}>
                {p.status === "SCHEDULED" && (
                  <div className="flex flex-wrap gap-1">
                    {p.startAt <= now && (<>
                      <ActionForm action={ptStatusAction.bind(null, p.id, "DONE")} submitLabel="Hoàn thành" toast inline>{null}</ActionForm>
                      <ActionForm action={ptStatusAction.bind(null, p.id, "NO_SHOW")} submitLabel="Vắng" variant="secondary" confirm={charge ? "Ghi hội viên vắng không báo trước? Gói sẽ bị trừ 1 buổi." : undefined} toast inline>{null}</ActionForm>
                    </>)}
                    {p.startAt.getTime() - now.getTime() >= noticeHours * 3_600_000 && (
                      <ActionForm action={ptStatusAction.bind(null, p.id, "NOTICE")} submitLabel="HV báo nghỉ" variant="secondary" confirm="Ghi hội viên báo nghỉ buổi này? Hội viên không bị trừ buổi." toast inline>{null}</ActionForm>
                    )}
                    <ActionForm action={ptStatusAction.bind(null, p.id, "CANCELLED")} submitLabel="Phòng gym hủy" variant="secondary" confirm="Phòng gym hủy buổi này? Hội viên không bị trừ buổi." toast inline>{null}</ActionForm>
                    {canSubstitute && p.startAt > now && (
                      <Link href={`/day-thay?trainer=${p.trainerId}&from=${toDateInput(p.startAt)}&to=${toDateInput(p.startAt)}`} className="self-center px-1 py-2 text-sm text-blue-700 hover:underline">Đổi HLV</Link>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Gói PT đang hiệu lực (đặt lịch tại trang chi tiết đăng ký)" className="mt-4">
        <Table head={["Đăng ký", "Hội viên", "HLV", "Lịch cố định", "Đã dùng", "Hết hạn"]} empty={ptSubs.length === 0}>
          {ptSubs.map((s) => (
            <tr key={s.id}>
              <td className={td}><Link href={`/subscriptions/${s.id}`} className="text-blue-700 hover:underline">{s.code}</Link></td>
              <td className={td}>{s.member.fullName}</td><td className={td}>{s.trainer?.fullName}</td>
              <td className={td}>{pat(s)}</td>
              <td className={td}>{s.sessionsUsed}/{s.sessionsTotal}</td><td className={td}>{fmtDate(s.endDate)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
