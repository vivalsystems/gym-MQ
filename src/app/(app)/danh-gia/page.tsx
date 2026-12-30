import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/stars";
import { Badge, Card, LinkButton, PageHeader, Pagination, Stat, Table, pageParam, td, tdNum } from "@/components/ui";
import { requirePageRole } from "@/lib/auth";
import { PAGE_SIZE } from "@/lib/constants";
import { addMonthsPeriod, periodOf, today } from "@/lib/dates";
import { fmtDateTime, fmtPeriod } from "@/lib/format";
import { LOW_RATING, feedbackReport, trainerFeedback } from "@/lib/services/feedback";

export const metadata: Metadata = { title: "Đánh giá" };

const score = (n: number) => `${n.toFixed(1).replace(".", ",")}/5`;

/** SC37 (BR-40): quản lý xem đủ theo tháng; HLV chỉ xem phần tổng hợp về mình. */
export default async function FeedbackPage({ searchParams }: PageProps<"/danh-gia">) {
  const s = await requirePageRole(["ADMIN", "TRAINER"]);
  return s.role === "ADMIN" ? <ManagerView sp={await searchParams} /> : <TrainerView employeeId={s.employeeId ?? -1} />;
}

async function TrainerView({ employeeId }: { employeeId: number }) {
  const { members, minMembers, result } = await trainerFeedback(employeeId);
  return (
    <div>
      <PageHeader title="Hội viên đánh giá về tôi" subtitle="Tính trên mọi buổi đã dạy. Nhận xét không ghi tên hội viên và ngày tập" />
      {!result ? (
        <Card><p className="text-sm text-slate-600">Đã có {members} hội viên đánh giá. Từ {minMembers} hội viên trở lên mới hiện điểm và nhận xét, để người chấm không bị nhận ra.</p></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <Stat label="Điểm người dạy" value={score(result.trainer)} tone="amber" icon="star" />
            <Stat label="Điểm buổi tập" value={score(result.session)} icon="calendar-days" />
            <Stat label="Số lượt đánh giá" value={result.count} hint={`Từ ${members} hội viên`} tone="green" icon="users" />
          </div>
          <Card title="Nhận xét" className="mt-4">
            {result.comments.length === 0 ? <p className="text-sm text-slate-500">Chưa có nhận xét.</p> : (
              <ul className="divide-y divide-slate-100">
                {result.comments.map((c, i) => <li key={i} className="py-2.5 text-sm break-words whitespace-pre-line first:pt-0 last:pb-0">{c}</li>)}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

async function ManagerView({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const period = typeof sp.period === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.period) ? sp.period : periodOf(today());
  const r = await feedbackReport(period);
  const lowOnly = sp.low === "1";
  const list = lowOnly ? r.rows.filter((x) => x.low) : r.rows;
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(list.length / PAGE_SIZE)));
  const lowBadge = (n: number) => (n > 0 ? <Badge tone="red">{n}</Badge> : 0);
  return (
    <div>
      <PageHeader
        title={`Đánh giá tháng ${fmtPeriod(period)}`}
        subtitle="Hội viên chấm sau buổi tập, tính theo tháng của buổi tập"
        actions={<>
          <LinkButton variant="secondary" href={`/danh-gia?period=${addMonthsPeriod(period, -1)}`}>← Tháng trước</LinkButton>
          <LinkButton variant="secondary" href={`/danh-gia?period=${addMonthsPeriod(period, 1)}`}>Tháng sau →</LinkButton>
        </>}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Điểm người dạy" value={r.total.count ? score(r.total.trainer) : "–"} tone="amber" icon="star" />
        <Stat label="Điểm buổi tập" value={r.total.count ? score(r.total.session) : "–"} icon="calendar-days" />
        <Stat label="Số lượt đánh giá" value={r.total.count} tone="green" icon="users" />
        <Stat label="Lượt điểm thấp" value={r.total.low} hint={`Có mục từ ${LOW_RATING} sao trở xuống`} tone="red" icon="alert-triangle" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Theo người dạy, điểm thấp xếp trước">
          <Table head={["Người dạy", "Điểm", "Số lượt", "Điểm thấp"]} empty={r.byTrainer.length === 0}>
            {r.byTrainer.map((x) => <tr key={x.key}><td className={td}>{x.name}</td><td className={tdNum}>{score(x.trainer)}</td><td className={tdNum}>{x.count}</td><td className={tdNum}>{lowBadge(x.low)}</td></tr>)}
          </Table>
        </Card>
        <Card title="Theo lớp, điểm thấp xếp trước">
          <Table head={["Lớp", "Điểm", "Số lượt", "Điểm thấp"]} empty={r.byClass.length === 0}>
            {r.byClass.map((x) => <tr key={x.key}><td className={td}>{x.name}</td><td className={tdNum}>{score(x.session)}</td><td className={tdNum}>{x.count}</td><td className={tdNum}>{lowBadge(x.low)}</td></tr>)}
          </Table>
        </Card>
      </div>
      <Card title={lowOnly ? "Các lượt điểm thấp" : "Từng lượt đánh giá"} className="mt-4"
        actions={<LinkButton variant="secondary" href={`/danh-gia?period=${period}${lowOnly ? "" : "&low=1"}`}>{lowOnly ? "Xem tất cả" : "Chỉ xem điểm thấp"}</LinkButton>}>
        <Table head={["Buổi tập", "Người dạy", "Hội viên", "Điểm buổi tập", "Điểm người dạy", "Nhận xét"]} empty={list.length === 0}>
          {list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((x) => (
            <tr key={x.id} data-testid="phieu">
              <td className={td}>{x.className}<div className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(x.sessionAt)}</div></td>
              <td className={td}>{x.trainerName}</td>
              <td className={td}><Link href={`/members/${x.member.id}`} className="font-medium text-brand-700 hover:underline">{x.member.fullName}</Link><div className="text-xs text-slate-500">{x.member.code}</div></td>
              <td className={`${td} whitespace-nowrap`}><Stars value={x.sessionRating} /></td>
              <td className={`${td} whitespace-nowrap`}><Stars value={x.trainerRating} /></td>
              <td className={`${td} min-w-48 break-words whitespace-pre-line`}>{x.comment}</td>
            </tr>
          ))}
        </Table>
        <Pagination total={list.length} page={page} pageSize={PAGE_SIZE} basePath="/danh-gia" params={sp} />
      </Card>
    </div>
  );
}
