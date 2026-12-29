import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import { fmtDate, fmtDateTime, money, moneyInWords } from "@/lib/format";
import { vnParts } from "@/lib/dates";
import { ASSUMED_METHOD, PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { logAction } from "@/lib/audit-log";
import { Icon } from "@/components/icons";
import { PrintButton } from "./print-button";

export const metadata = { title: "Phiếu thu" };

/**
 * Phiếu thu nội bộ khổ A5 (SC20). Đây là chứng từ nội bộ xác nhận đã nhận tiền,
 * không thay thế hóa đơn điện tử theo quy định về hóa đơn.
 */
export default async function PaymentPrintPage({ params }: PageProps<"/payments/[id]/print">) {
  const session = await requireRole(ACTION_ROLES.paymentPrint);
  const { id } = await params;
  const p = await db.payment.findUnique({
    where: { id: Number(id) },
    include: { member: true, receivedBy: true, subscription: { include: { package: true } } },
  });
  if (!p) notFound();
  const [gymName, address, phone] = await Promise.all([
    getSetting("GYM_NAME", p.paidAt),
    getSetting("GYM_ADDRESS", p.paidAt).catch(() => ""),
    getSetting("GYM_PHONE", p.paidAt).catch(() => ""),
  ]);
  await logAction(session, "PRINT", "Payment", p.code, `In phiếu thu ${p.code}`);
  const d = vnParts(p.paidAt);
  const isVoid = p.status === "VOID";
  const isAssumed = p.method === ASSUMED_METHOD; // BR-37
  const stamp = isVoid ? "ĐÃ HỦY" : isAssumed ? "GIẢ ĐỊNH" : null;

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <style>{`@page { size: A5 landscape; margin: 10mm; } @media print { .no-print { display: none !important; } }`}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-2 px-4 sm:px-0">
        <Link href={`/subscriptions/${p.subscriptionId}`} className="flex min-h-11 items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          <Icon name="chevron-left" className="h-5 w-5" />
          Quay lại đăng ký {p.subscription.code}
        </Link>
        <PrintButton />
      </div>
      <article className="relative mx-auto max-w-[210mm] bg-white p-8 text-[13px] leading-relaxed text-slate-900 shadow print:max-w-none print:p-0 print:shadow-none">
        {stamp && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded border-4 border-rose-500 px-6 py-2 text-5xl font-bold text-rose-500/70">{stamp}</span>
          </div>
        )}
        <header className="flex items-start justify-between gap-4">
          <div>
            <div className="text-base font-bold uppercase">{gymName}</div>
            {address && <div>Địa chỉ: {address}</div>}
            {phone && <div>Điện thoại: {phone}</div>}
          </div>
          <div className="text-right">
            <div>Số: <b>{p.code}</b></div>
            <div>Mã đăng ký: {p.subscription.code}</div>
          </div>
        </header>
        <h1 className="mt-4 text-center text-xl font-bold">PHIẾU THU</h1>
        <p className="text-center italic">Ngày {String(d.day).padStart(2, "0")} tháng {String(d.month).padStart(2, "0")} năm {d.year}</p>
        <dl className="mt-4 grid grid-cols-[11rem_1fr] gap-y-1.5">
          <dt>Họ tên người nộp tiền:</dt><dd className="font-semibold">{p.member.fullName} ({p.member.code})</dd>
          <dt>Số điện thoại:</dt><dd>{p.member.phone}</dd>
          <dt>Lý do nộp:</dt>
          <dd>
            Thanh toán gói “{p.subscription.packageName}”, hiệu lực {fmtDate(p.subscription.startDate)} – {fmtDate(p.subscription.endDate)}
            {p.note ? `. ${p.note}` : ""}
          </dd>
          <dt>Số tiền:</dt><dd className="font-semibold">{money(p.amount)}</dd>
          <dt>Viết bằng chữ:</dt><dd className="italic">{moneyInWords(p.amount)}.</dd>
          <dt>Hình thức thanh toán:</dt><dd>{PAYMENT_METHOD_LABEL[p.method] ?? p.method}</dd>
          <dt>Thời điểm thu:</dt><dd>{fmtDateTime(p.paidAt)}</dd>
          {isVoid && (<><dt>Lý do hủy:</dt><dd className="text-rose-600">{p.voidReason}</dd></>)}
        </dl>
        <div className="mt-8 grid grid-cols-2 text-center">
          <div>
            <div className="font-semibold">Người nộp tiền</div>
            <div className="text-xs italic">(Ký, ghi rõ họ tên)</div>
            <div className="mt-16">{p.member.fullName}</div>
          </div>
          <div>
            <div className="font-semibold">Người thu tiền</div>
            <div className="text-xs italic">(Ký, ghi rõ họ tên)</div>
            <div className="mt-16">{p.receivedBy?.fullName ?? ""}</div>
          </div>
        </div>
        <p className="mt-6 border-t pt-2 text-[11px] text-slate-500">
          {isAssumed ? "Phiếu giả định đã thu, chưa có giao dịch tiền thật, không dùng làm chứng từ." : "Phiếu thu nội bộ xác nhận đã nhận tiền, không thay thế hóa đơn."} In lúc {fmtDateTime(new Date())} bởi {session.fullName}.
        </p>
      </article>
    </div>
  );
}
