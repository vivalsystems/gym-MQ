import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { memberScope, subscriptionScope, within } from "@/lib/scope";
import { ACTION_ROLES } from "@/lib/permissions";
import { fmtDate, fmtDateTime, fmtTime, money } from "@/lib/format";
import { GENDER_LABEL, PAYMENT_METHOD_LABEL, SESSION_STATUS_LABEL, SUB_STATUS_LABEL } from "@/lib/constants";
import { paidMap, syncSubscriptionStatuses } from "@/lib/services/subscription";
import { NextStep } from "@/components/next-step";
import { PortalAccountCard } from "./portal-account-card";
import { Badge, Card, LinkButton, PageHeader, Table, td, tdNum } from "@/components/ui";

/** Tên tab là tên hội viên. BR-25: ngoài phạm vi thì không lộ tên. */
export async function generateMetadata({ params }: PageProps<"/members/[id]">): Promise<Metadata> {
  const session = await requireSession();
  const { id } = await params;
  const m = await db.member.findFirst({ where: within(memberScope(session), { id: Number(id) || -1 }), select: { fullName: true, code: true } });
  return { title: m ? `${m.fullName} (${m.code})` : "Không tìm thấy" };
}

export default async function MemberDetailPage({ params }: PageProps<"/members/[id]">) {
  const session = await requireSession();
  await syncSubscriptionStatuses();
  const { id } = await params;
  const subScope = subscriptionScope(session);
  // BR-25: findFirst + phạm vi -> hội viên ngoài phạm vi trả 404 như không tồn tại
  const m = await db.member.findFirst({
    where: within(memberScope(session), { id: Number(id) || -1 }),
    include: {
      subscriptions: { where: subScope, include: { package: true, trainer: true }, orderBy: { startDate: "desc" } },
      payments: { where: subScope && { subscription: subScope }, orderBy: { paidAt: "desc" } },
      checkIns: { orderBy: { checkInAt: "desc" }, take: 15 },
      portalAccount: { omit: { passwordHash: true, activationHash: true } },
      ptSessions: { include: { trainer: true }, orderBy: { startAt: "desc" }, take: 10 },
    },
  });
  if (!m) notFound();
  const paid = await paidMap(m.subscriptions.map((s) => s.id));
  const totalDebt = m.subscriptions.filter((s) => s.status !== "CANCELLED").reduce((x, s) => x + s.finalAmount - (paid.get(s.id) ?? 0), 0);
  const canWrite = (ACTION_ROLES.memberWrite as readonly string[]).includes(session.role);
  const canPortal = (ACTION_ROLES.portalAccountWrite as readonly string[]).includes(session.role);

  const usable = m.subscriptions.filter((s) => s.status === "ACTIVE" || s.status === "FROZEN");
  const owing = m.subscriptions.find((s) => s.status !== "CANCELLED" && s.finalAmount > (paid.get(s.id) ?? 0));
  const step =
    !canWrite || m.status !== "ACTIVE" ? null
    : usable.length === 0 ? { text: m.subscriptions.length ? "hội viên không còn gói hiệu lực, đăng ký gói mới để vào tập." : "hội viên chưa có gói tập, đăng ký gói để vào tập.", label: "Đăng ký gói", href: `/subscriptions/new?memberId=${m.id}` }
    : owing ? { text: `thu nốt ${money(owing.finalAmount - (paid.get(owing.id) ?? 0))} của đăng ký ${owing.code}.`, label: "Thu tiền", href: `/subscriptions/${owing.id}#thu-tien` }
    : canPortal && !m.portalAccount ? { text: "cấp mã cổng hội viên để khách tự xem gói, đặt lớp và lấy mã QR.", label: "Cấp mã", href: "#cong-hoi-vien" }
    : null;

  return (
    <div>
      <PageHeader
        title={`${m.fullName} (${m.code})`}
        subtitle={`Tham gia ${fmtDate(m.joinedAt)}`}
        actions={canWrite && (<><LinkButton href={`/subscriptions/new?memberId=${m.id}`}>+ Đăng ký gói</LinkButton><LinkButton variant="secondary" href={`/members/${m.id}/edit`}>Sửa</LinkButton></>)}
      />
      {step && <NextStep {...step} />}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <Card title="Thông tin">
            <dl className="grid grid-cols-3 gap-y-1.5 text-sm">
              <dt className="text-slate-500">Điện thoại</dt><dd className="col-span-2">{m.phone}</dd>
              <dt className="text-slate-500">Giới tính</dt><dd className="col-span-2">{m.gender ? GENDER_LABEL[m.gender] : ""}</dd>
              <dt className="text-slate-500">Ngày sinh</dt><dd className="col-span-2">{fmtDate(m.birthDate)}</dd>
              <dt className="text-slate-500">Email</dt><dd className="col-span-2">{m.email}</dd>
              <dt className="text-slate-500">Địa chỉ</dt><dd className="col-span-2">{m.address}</dd>
              <dt className="text-slate-500">Trạng thái</dt><dd className="col-span-2"><Badge status={m.status}>{m.status === "ACTIVE" ? "Hoạt động" : "Ngừng"}</Badge></dd>
              <dt className="text-slate-500">Công nợ</dt><dd className={`col-span-2 font-medium ${totalDebt > 0 ? "text-red-600" : ""}`}>{money(totalDebt)}</dd>
            </dl>
            {m.note && <p className="mt-2 text-sm text-slate-600">{m.note}</p>}
          </Card>
          {canPortal && <div id="cong-hoi-vien"><PortalAccountCard memberId={m.id} memberActive={m.status === "ACTIVE"} account={m.portalAccount} /></div>}
        </div>
        <Card title="Đăng ký gói" className="lg:col-span-2">
          <Table head={["Mã", "Gói", "Hiệu lực", "Buổi PT", "Thành tiền", "Còn nợ", "Trạng thái"]} empty={m.subscriptions.length === 0}>
            {m.subscriptions.map((s) => {
              const debt = s.finalAmount - (paid.get(s.id) ?? 0);
              return (
                <tr key={s.id}>
                  <td className={td}><Link className="text-blue-700 hover:underline" href={`/subscriptions/${s.id}`}>{s.code}</Link></td>
                  <td className={td}>{s.packageName}{s.trainer && <div className="text-xs text-slate-500">PT: {s.trainer.fullName}</div>}</td>
                  <td className={td}>{fmtDate(s.startDate)} – {fmtDate(s.endDate)}</td>
                  <td className={td}>{s.sessionsTotal ? `${s.sessionsUsed}/${s.sessionsTotal}` : ""}</td>
                  <td className={tdNum}>{money(s.finalAmount)}</td>
                  <td className={tdNum}>{s.status !== "CANCELLED" && debt > 0 ? <span className="text-red-600">{money(debt)}</span> : ""}</td>
                  <td className={td}><Badge status={s.status}>{SUB_STATUS_LABEL[s.status]}</Badge></td>
                </tr>
              );
            })}
          </Table>
        </Card>
        <Card title="Phiếu thu">
          <Table head={["Mã", "Ngày", "Số tiền", "Phương thức"]} empty={m.payments.length === 0}>
            {m.payments.map((p) => (
              <tr key={p.id} className={p.status === "VOID" ? "text-slate-400 line-through" : ""}>
                <td className={td}>{p.code}</td><td className={td}>{fmtDate(p.paidAt)}</td>
                <td className={tdNum}>{money(p.amount)}</td><td className={td}>{PAYMENT_METHOD_LABEL[p.method]}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="Check-in gần đây">
          <Table head={["Vào", "Ra"]} empty={m.checkIns.length === 0}>
            {m.checkIns.map((c) => (
              <tr key={c.id}><td className={td}>{fmtDateTime(c.checkInAt)}</td><td className={td}>{fmtTime(c.checkOutAt)}</td></tr>
            ))}
          </Table>
        </Card>
        <Card title="Buổi PT gần đây">
          <Table head={["Thời gian", "HLV", "Trạng thái"]} empty={m.ptSessions.length === 0}>
            {m.ptSessions.map((p) => (
              <tr key={p.id}><td className={td}>{fmtDateTime(p.startAt)}</td><td className={td}>{p.trainer.fullName}</td><td className={td}><Badge status={p.status}>{SESSION_STATUS_LABEL[p.status]}</Badge></td></tr>
            ))}
          </Table>
        </Card>
      </div>
    </div>
  );
}
