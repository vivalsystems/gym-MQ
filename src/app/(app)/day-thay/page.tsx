import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { addDays, parseDateInput, toDateInput, today } from "@/lib/dates";
import { fmtDate, fmtTime } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Card, Field, FilterBar, PageHeader, Table, inputCls, td } from "@/components/ui";
import { affectedSessions } from "@/lib/services/day-thay";
import { substituteAction } from "./actions";

export const metadata: Metadata = { title: "Dạy thay" };

/**
 * BR-27: tiện ích "HLV A nghỉ" (Quản lý, Lễ tân). Chọn HLV và khoảng ngày nghỉ, hệ thống liệt kê mọi buổi lớp, buổi PT
 * chưa diễn ra của HLV đó kèm danh sách HLV còn rảnh đúng khung giờ, rồi chuyển từng buổi cho người dạy thay.
 */
export default async function DayThayPage({ searchParams }: PageProps<"/day-thay">) {
  await requirePageRole(ACTION_ROLES.trainerSubstitute);
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const fromS = str("from") || toDateInput(today());
  const toS = str("to") || fromS;
  const trainerId = Number(str("trainer")) || null;
  const from = parseDateInput(fromS);
  const toExcl = addDays(parseDateInput(toS), 1);

  const [trainers, sessions, covered] = await Promise.all([
    db.employee.findMany({ where: { position: "TRAINER", status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
    trainerId ? affectedSessions(trainerId, from, toExcl) : Promise.resolve([]),
    // Buổi đang có người dạy thay, sắp diễn ra (để lễ tân rà lại hoặc trả về HLV ban đầu)
    Promise.all([
      db.classSession.findMany({
        where: { originalTrainerId: { not: null }, status: "SCHEDULED", startAt: { gte: new Date() } },
        include: { trainer: true, originalTrainer: true, classType: true },
        orderBy: { startAt: "asc" },
        take: 20,
      }),
      db.ptSession.findMany({
        where: { originalTrainerId: { not: null }, status: "SCHEDULED", startAt: { gte: new Date() } },
        include: { trainer: true, originalTrainer: true, member: true },
        orderBy: { startAt: "asc" },
        take: 20,
      }),
    ]),
  ]);
  const coveredRows = [
    ...covered[0].map((c) => ({ key: `c${c.id}`, href: `/classes/${c.id}`, title: `Lớp ${c.classType.name}`, startAt: c.startAt, by: c.trainer.fullName, for: c.originalTrainer?.fullName ?? "", reason: c.substituteReason ?? "" })),
    ...covered[1].map((p) => ({ key: `p${p.id}`, href: `/subscriptions/${p.subscriptionId}`, title: `PT · ${p.member.fullName}`, startAt: p.startAt, by: p.trainer.fullName, for: p.originalTrainer?.fullName ?? "", reason: p.substituteReason ?? "" })),
  ].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());

  return (
    <div>
      <PageHeader title="Đổi HLV dạy thay" subtitle="Chọn HLV nghỉ và khoảng ngày; chỉ đổi được buổi chưa diễn ra. Hoa hồng buổi PT tính cho người dạy thay, gói PT vẫn thuộc HLV phụ trách." />
      <Card>
        <FilterBar>
          <Field label="HLV nghỉ">
            <select name="trainer" defaultValue={trainerId ?? ""} className={inputCls}>
              <option value="">-- Chọn HLV --</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select>
          </Field>
          <Field label="Từ ngày"><input type="date" name="from" defaultValue={fromS} className={inputCls} /></Field>
          <Field label="Đến ngày"><input type="date" name="to" defaultValue={toS} className={inputCls} /></Field>
        </FilterBar>
        {!trainerId && <p className="text-sm text-slate-500">Chọn HLV nghỉ và khoảng ngày rồi bấm Lọc để thấy các buổi cần đổi người dạy.</p>}
        {trainerId && (
          <Table head={["Ngày", "Giờ", "Buổi", "Chuyển cho"]} empty={sessions.length === 0}>
            {sessions.map((x) => (
              <tr key={`${x.kind}${x.id}`}>
                <td className={td}>{fmtDate(x.startAt)}</td>
                <td className={td}>{fmtTime(x.startAt)}–{fmtTime(x.endAt)}</td>
                <td className={td}>{x.title}</td>
                <td className={td}>
                  {x.freeTrainers.length === 0 ? (
                    <span className="text-sm text-red-600">Không còn HLV rảnh khung giờ này</span>
                  ) : (
                    <ActionForm action={substituteAction.bind(null, x.kind, x.id)} submitLabel="Đổi HLV" toast inline>
                      <select name="newTrainerId" className={inputCls} aria-label="HLV dạy thay">
                        {x.freeTrainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
                      </select>
                      <input name="reason" placeholder="Lý do (bắt buộc)" className={inputCls} aria-label="Lý do" />
                    </ActionForm>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Buổi đang có người dạy thay (sắp diễn ra)" className="mt-4">
        <Table head={["Ngày", "Giờ", "Buổi", "Người dạy", "Dạy thay cho", "Lý do"]} empty={coveredRows.length === 0}>
          {coveredRows.map((r) => (
            <tr key={r.key}>
              <td className={td}>{fmtDate(r.startAt)}</td><td className={td}>{fmtTime(r.startAt)}</td>
              <td className={td}><Link href={r.href} className="text-blue-700 hover:underline">{r.title}</Link></td>
              <td className={td}>{r.by}</td><td className={td}>{r.for}</td><td className={td}>{r.reason}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
