import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { subscriptionScope, within } from "@/lib/scope";
import { ACTION_ROLES } from "@/lib/permissions";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { getNumber } from "@/lib/settings";
import { addDays, parseDateInput, toDateInput, toDateTimeInput, today } from "@/lib/dates";
import { FREEZE_STATUS_LABEL, ASSUMED_METHOD, PAYMENT_METHOD_LABEL, SESSION_STATUS_LABEL, SUB_STATUS_LABEL } from "@/lib/constants";
import { paidAmount, syncSubscriptionStatuses } from "@/lib/services/subscription";
import { NextStep } from "@/components/next-step";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";
import { PtSlotPicker } from "@/components/pt-slot-picker";
import { describePattern, subPattern } from "@/lib/pt-pattern";
import { addPaymentAction, cancelSubscriptionAction, createFreezeAction, endFreezeAction, fixedScheduleAction, movePtAction, schedulePtAction, subSlotSearch, voidPaymentAction } from "../actions";

const has = (roles: readonly string[], r: string) => roles.includes(r);

/** Tên tab là mã đăng ký. BR-21, BR-25: ngoài phạm vi thì không lộ mã. */
export async function generateMetadata({ params }: PageProps<"/subscriptions/[id]">): Promise<Metadata> {
  const session = await requireSession();
  const { id } = await params;
  const s = await db.subscription.findFirst({ where: within(subscriptionScope(session), { id: Number(id) || -1 }), select: { code: true } });
  return { title: s ? `Đăng ký ${s.code}` : "Không tìm thấy" };
}

export default async function SubscriptionDetailPage({ params, searchParams }: PageProps<"/subscriptions/[id]">) {
  const session = await requireSession();
  await syncSubscriptionStatuses();
  const { id } = await params;
  // BR-21, BR-25: ngoài phạm vi (Sale không bán, HLV không phụ trách) trả 404 như không tồn tại
  const s = await db.subscription.findFirst({
    where: within(subscriptionScope(session), { id: Number(id) || -1 }),
    include: {
      member: { include: { portalAccount: { select: { id: true } } } }, package: true, saleEmployee: true, trainer: true,
      payments: { include: { receivedBy: true, commissions: true }, orderBy: { paidAt: "asc" } },
      ptSessions: { include: { trainer: true }, orderBy: { startAt: "asc" } },
      ptRequests: { where: { status: { in: ["PENDING", "OFFERED"] } }, select: { id: true } },
      freezes: { orderBy: { fromDate: "asc" } },
    },
  });
  if (!s) notFound();
  const paid = await paidAmount(s.id);
  const debt = s.finalAmount - paid;
  const noticeHours = await getNumber("PT_ABSENCE_NOTICE_HOURS");
  const path = `/subscriptions/${s.id}`;
  const scheduled = s.ptSessions.filter((p) => p.status === "SCHEDULED").length;
  const canSchedule = has(ACTION_ROLES.ptSchedule, session.role);
  const pattern = subPattern(s);
  const left = (s.sessionsTotal ?? 0) - s.sessionsUsed;
  const trainers = s.packageType === "PT" && canSchedule
    ? await db.employee.findMany({ where: { position: "TRAINER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } })
    : [];
  // Ngày vướng lúc bán gói, truyền qua URL sau khi chuyển trang; chỉ nhận đúng dạng ngày
  const { vuong } = await searchParams;
  const blocked = typeof vuong === "string" ? vuong.split("_").filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];

  const unplanned = left - scheduled;
  const step =
    s.status !== "CANCELLED" && debt > 0 && has(ACTION_ROLES.paymentWrite, session.role) ? { text: `thu nốt ${money(debt)}.`, label: "Tới ô thu tiền", href: "#thu-tien" }
    : s.status === "ACTIVE" && s.packageType === "PT" && unplanned > 0 && canSchedule ? { text: `xếp lịch cho ${unplanned} buổi PT còn lại.`, label: "Xếp lịch", href: "#lich-pt" }
    : s.status === "ACTIVE" && !s.member.portalAccount && has(ACTION_ROLES.portalAccountWrite, session.role) ? { text: "cấp mã cổng hội viên để khách tự xem gói, đặt lớp và lấy mã QR.", label: "Mở hồ sơ để cấp mã", href: `/members/${s.memberId}#cong-hoi-vien` }
    : null;

  return (
    <div>
      <PageHeader title={`Đăng ký ${s.code}`} subtitle={`Lập ngày ${fmtDateTime(s.createdAt)}`} />
      {step && <NextStep {...step} />}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Thông tin đăng ký">
          <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
            <dt className="text-slate-500">Hội viên</dt><dd><Link className="text-blue-700 hover:underline" href={`/members/${s.memberId}`}>{s.member.fullName}</Link></dd>
            <dt className="text-slate-500">Gói</dt><dd>{s.packageName}</dd>
            <dt className="text-slate-500">Hiệu lực</dt><dd>{fmtDate(s.startDate)} – {fmtDate(s.endDate)}</dd>
            {s.sessionsTotal && (<><dt className="text-slate-500">Buổi PT đã dùng</dt><dd>{s.sessionsUsed}/{s.sessionsTotal}</dd></>)}
            {s.trainer && (<><dt className="text-slate-500">HLV</dt><dd>{s.trainer.fullName}</dd></>)}
            <dt className="text-slate-500">Nhân viên tư vấn</dt><dd>{s.saleEmployee?.fullName ?? "—"}</dd>
            <dt className="text-slate-500">Giá niêm yết</dt><dd>{money(s.listPrice)}</dd>
            <dt className="text-slate-500">Giảm giá</dt><dd>{money(s.discount)}</dd>
            <dt className="text-slate-500">Thành tiền</dt><dd className="font-medium">{money(s.finalAmount)}</dd>
            <dt className="text-slate-500">Đã thu</dt><dd>{money(paid)}</dd>
            <dt className="text-slate-500">Còn nợ</dt><dd className={debt > 0 ? "font-medium text-red-600" : ""}>{money(debt)}</dd>
            <dt className="text-slate-500">Trạng thái</dt><dd><Badge status={s.status}>{SUB_STATUS_LABEL[s.status]}</Badge></dd>
          </dl>
          {s.status !== "CANCELLED" && paid === 0 && has(ACTION_ROLES.subscriptionWrite, session.role) && (
            <div className="mt-3 border-t pt-3">
              <ActionForm action={cancelSubscriptionAction.bind(null, s.id)} submitLabel="Hủy đăng ký" variant="danger" confirm="Hủy đăng ký này?" inline>{null}</ActionForm>
            </div>
          )}
        </Card>

        <Card title="Phiếu thu" className="lg:col-span-2">
          <Table head={["Mã", "Thời gian", "Số tiền", "Phương thức", "Người thu", "Hoa hồng sale", ""]} empty={s.payments.length === 0}>
            {s.payments.map((p) => (
              <tr key={p.id} className={p.status === "VOID" ? "text-slate-400" : ""}>
                <td className={td}>
                  {has(ACTION_ROLES.paymentPrint, session.role) ? (
                    <Link href={`/payments/${p.id}/print`} target="_blank" className="text-blue-700 hover:underline" title="In phiếu thu">{p.code}</Link>
                  ) : p.code}
                </td>
                <td className={td}>{fmtDateTime(p.paidAt)}</td>
                <td className={`${tdNum} ${p.status === "VOID" ? "line-through" : ""}`}>{money(p.amount)}</td>
                <td className={td}>{PAYMENT_METHOD_LABEL[p.method]}</td>
                <td className={td}>{p.receivedBy?.fullName}</td>
                <td className={tdNum}>{p.commissions.map((c) => money(c.amount)).join(", ")}</td>
                <td className={td}>
                  {p.status === "VOID" ? (
                    <span title={p.voidReason ?? ""}><Badge status="VOID">Đã hủy</Badge> <span className="text-xs">{p.voidReason}</span></span>
                  ) : (
                    has(ACTION_ROLES.paymentVoid, session.role) && (
                      <details>
                        <summary className="cursor-pointer text-xs text-red-600">Hủy phiếu</summary>
                        <ActionForm action={voidPaymentAction.bind(null, p.id, path)} submitLabel="Xác nhận hủy" variant="danger" className="mt-1">
                          <input name="reason" placeholder="Lý do hủy" className={inputCls} />
                        </ActionForm>
                      </details>
                    )
                  )}
                </td>
              </tr>
            ))}
          </Table>
          {s.payments.some((p) => p.status === "VALID" && p.method === ASSUMED_METHOD) && (
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              Phiếu giả định đã thu không tính vào doanh thu. Khi nhận tiền thật: Kế toán hoặc Quản lý hủy phiếu này, rồi lập phiếu thu theo số tiền thực nhận.
            </p>
          )}
          {debt > 0 && s.status !== "CANCELLED" && has(ACTION_ROLES.paymentWrite, session.role) && (
            <div id="thu-tien" className="mt-4 border-t pt-3">
              <h3 className="mb-2 text-sm font-semibold">Lập phiếu thu</h3>
              <ActionForm action={addPaymentAction.bind(null, s.id)} submitLabel="Thu tiền" resetOnSuccess>
                {/* BR-24: khóa chống gửi lặp, sinh mới mỗi lần trang được hiển thị lại */}
                <input type="hidden" name="requestKey" defaultValue={randomUUID()} />
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="Số tiền (đồng)"><input name="amount" type="number" step={1000} defaultValue={debt} className={inputCls} /></Field>
                  <Field label="Phương thức">
                    <select name="method" className={inputCls}><option value="CASH">Tiền mặt</option><option value="TRANSFER">Chuyển khoản</option><option value="CARD">Thẻ</option></select>
                  </Field>
                  <Field label="Ghi chú"><input name="note" className={inputCls} /></Field>
                </div>
              </ActionForm>
            </div>
          )}
        </Card>

        {(s.freezes.length > 0 || has(ACTION_ROLES.freezeWrite, session.role)) && (
          <Card title="Bảo lưu gói" className="lg:col-span-3">
            <Table head={["Từ ngày", "Đến ngày", "Số ngày", "Lý do", "Trạng thái", ""]} empty={s.freezes.length === 0}>
              {s.freezes.map((f) => (
                <tr key={f.id} className={f.status === "CANCELLED" ? "text-slate-400" : ""}>
                  <td className={td}>{fmtDate(f.fromDate)}</td>
                  <td className={td}>{fmtDate(f.toDate)}</td>
                  <td className={tdNum}>{f.days}</td>
                  <td className={td}>{f.reason}</td>
                  <td className={td}><Badge status={f.status === "ACTIVE" ? (f.toDate < today() ? "DONE" : "SCHEDULED") : f.status}>{f.status === "ACTIVE" && f.toDate < today() ? "Đã hết kỳ" : FREEZE_STATUS_LABEL[f.status]}</Badge></td>
                  <td className={td}>
                    {f.status === "ACTIVE" && f.toDate >= today() && has(ACTION_ROLES.freezeWrite, session.role) && (
                      <ActionForm action={endFreezeAction.bind(null, f.id, s.id)} submitLabel={f.fromDate > today() ? "Hủy kỳ" : "Kết thúc sớm"} variant="danger" confirm="Kết thúc kỳ bảo lưu này? Số ngày chưa dùng được trả lại." inline>{null}</ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
            {(s.status === "ACTIVE" || s.status === "FROZEN") && has(ACTION_ROLES.freezeWrite, session.role) && (
              <div className="mt-3 border-t pt-3">
                <h3 className="mb-2 text-sm font-semibold">Đăng ký bảo lưu</h3>
                <ActionForm action={createFreezeAction.bind(null, s.id)} submitLabel="Bảo lưu" resetOnSuccess>
                  <div className="grid gap-3 md:grid-cols-3">
                    <Field label="Từ ngày"><input type="date" name="fromDate" defaultValue={toDateInput(today())} className={inputCls} /></Field>
                    <Field label="Số ngày"><input type="number" name="days" min={1} defaultValue={7} className={inputCls} /></Field>
                    <Field label="Lý do"><input name="reason" placeholder="Ví dụ: đi công tác, ốm" className={inputCls} /></Field>
                  </div>
                </ActionForm>
                <p className="mt-2 text-xs text-slate-500">Ngày kết thúc gói tự lùi đúng số ngày bảo lưu. Giới hạn số ngày và số lần theo tham số hệ thống.</p>
              </div>
            )}
          </Card>
        )}

        {s.packageType === "PT" && (
          <div id="lich-pt" className="lg:col-span-3"><Card title="Buổi PT">
            <div className="mb-4 text-sm">
              <p><span className="text-slate-500">Lịch cố định:</span> <span className="font-medium">{pattern ? describePattern(pattern) : "Chưa có, đang xếp từng buổi"}</span></p>
              <p className="mt-1 text-slate-500">Đã dùng {s.sessionsUsed}, đã lên lịch {scheduled}, chưa xếp {Math.max(0, left - scheduled)} buổi.</p>
              {blocked.length > 0 && (
                <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
                  {blocked.length} ngày trong khung bị vướng nên đã dời sang ngày kế tiếp của khung: {blocked.map((d) => fmtDate(parseDateInput(d))).join(", ")}. Muốn tập bù ngày khác thì bấm Dời ở buổi tương ứng.
                </p>
              )}
              {s.ptRequests.length > 0 && canSchedule && (
                <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-brand-700">Hội viên đang có <Link href={`/yeu-cau-lich#yc-${s.ptRequests[0].id}`} className="font-medium underline">yêu cầu lịch tập</Link> chưa chốt.</p>
              )}
            </div>
            <Table head={["#", "Thời gian", "Thời lượng", "HLV", "Trạng thái", ""]} empty={s.ptSessions.length === 0}>
              {s.ptSessions.map((p, i) => (
                <tr key={p.id}>
                  <td className={td}>{i + 1}</td><td className={td}>{fmtDateTime(p.startAt)}</td><td className={td}>{p.durationMin} phút</td>
                  <td className={td}>{p.trainer.fullName}</td>
                  <td className={td}><Badge status={p.status}>{SESSION_STATUS_LABEL[p.status]}</Badge>{p.noShowCharged && <span className="ml-1.5 text-xs text-slate-500">trừ 1 buổi</span>}{p.note && <span className="ml-1.5 text-xs text-slate-500">{p.note}</span>}</td>
                  <td className={td}>
                    {p.status === "SCHEDULED" && s.status === "ACTIVE" && canSchedule && (
                      <details>
                        <summary className="cursor-pointer text-xs text-blue-700">Dời</summary>
                        <ActionForm action={movePtAction.bind(null, p.id, s.id)} submitLabel="Dời buổi" variant="secondary" className="mt-1">
                          <input type="datetime-local" name="startAt" aria-label="Thời gian mới" defaultValue={toDateTimeInput(p.startAt)} className={inputCls} />
                        </ActionForm>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
            {s.status === "ACTIVE" && left > 0 && canSchedule && (
              <details className="mt-3 border-t pt-3" open={!pattern}>
                <summary className="cursor-pointer text-sm font-semibold">{pattern ? "Đổi khung giờ" : "Đặt lịch cố định"}</summary>
                <ActionForm action={fixedScheduleAction.bind(null, s.id)} submitLabel={pattern ? "Đổi khung giờ" : "Xếp lịch cố định"} className="mt-3 max-w-xl">
                  <PtSlotPicker trainers={trainers} search={subSlotSearch.bind(null, s.id)} initial={pattern} trainerId={s.trainerId} fromDate={toDateInput(addDays(today(), 1))} />
                </ActionForm>
                <p className="mt-2 text-xs text-slate-500">Buổi đã tập và buổi sắp diễn ra trong {noticeHours} giờ tới giữ nguyên. Các buổi chưa tập khác chuyển sang khung giờ mới.</p>
              </details>
            )}
            {s.status === "ACTIVE" && s.sessionsUsed + scheduled < (s.sessionsTotal ?? 0) && canSchedule && (
              <div className="mt-3 border-t pt-3">
                <h3 className="mb-2 text-sm font-semibold">Xếp từng buổi</h3>
                <ActionForm action={schedulePtAction.bind(null, s.id)} submitLabel="Xếp lịch PT" inline>
                  <input type="datetime-local" name="startAt" defaultValue={toDateTimeInput(new Date())} className={inputCls} />
                  <select name="durationMin" className={inputCls} defaultValue="60"><option value="60">60 phút</option><option value="90">90 phút</option></select>
                </ActionForm>
              </div>
            )}
          </Card></div>
        )}
      </div>
    </div>
  );
}
