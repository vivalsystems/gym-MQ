import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { PAYMENT_METHOD_LABEL, SUB_STATUS_LABEL } from "@/lib/constants";
import { fmtDate, fmtDateTime, fmtTime, money } from "@/lib/format";
import { requireMemberPage } from "@/lib/member-auth";
import { memberPackages } from "@/lib/services/portal";

const row = "flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0";

export const metadata: Metadata = { title: "Gói của tôi" };

/** SC28: gói, công nợ, phiếu thu và lượt vào của chính hội viên. */
export default async function MemberPackagesPage() {
  const m = await requireMemberPage();
  const { subs, payments, checkIns } = await memberPackages(m.id);
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Gói của tôi</h1>
      {subs.length === 0 && <Card><p className="text-sm text-slate-500">Chưa đăng ký gói nào.</p></Card>}
      {subs.map((s) => (
        <Card key={s.id}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-semibold">{s.packageName}</div>
              <div className="text-sm text-slate-500">{s.code} · {fmtDate(s.startDate)} – {fmtDate(s.endDate)}</div>
            </div>
            <Badge status={s.status}>{SUB_STATUS_LABEL[s.status]}</Badge>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
            <dt className="text-slate-500">Thành tiền</dt><dd className="text-right tabular-nums">{money(s.finalAmount)}</dd>
            {s.debt > 0 && <><dt className="text-slate-500">Còn phải thanh toán</dt><dd className="text-right font-medium text-red-600 tabular-nums">{money(s.debt)}</dd></>}
            {s.sessionsTotal && <><dt className="text-slate-500">Buổi PT đã dùng</dt><dd className="text-right tabular-nums">{s.sessionsUsed}/{s.sessionsTotal}</dd></>}
            {s.trainer && <><dt className="text-slate-500">HLV phụ trách</dt><dd className="text-right">{s.trainer.fullName}</dd></>}
          </dl>
        </Card>
      ))}
      <Card title="Phiếu thu">
        {payments.length === 0 && <p className="text-sm text-slate-500">Chưa có phiếu thu.</p>}
        <ul className="divide-y divide-slate-100">
          {payments.map((p) => (
            <li key={p.id} className={row}>
              <span>{p.code}<span className="block text-slate-500">{fmtDate(p.paidAt)} · {PAYMENT_METHOD_LABEL[p.method]}</span></span>
              <span className="font-medium tabular-nums">{money(p.amount)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Lượt vào gần đây">
        {checkIns.length === 0 && <p className="text-sm text-slate-500">Chưa có lượt vào.</p>}
        <ul className="divide-y divide-slate-100">
          {checkIns.map((c) => (
            <li key={c.id} className={`${row} tabular-nums`}>
              <span>{fmtDateTime(c.checkInAt)}</span>
              <span className="text-slate-500">{c.checkOutAt ? `Ra ${fmtTime(c.checkOutAt)}` : ""}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
