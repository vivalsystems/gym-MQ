import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { requirePageRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { ASSUMED_PAYMENT } from "@/lib/services/payment";
import { debtList } from "@/lib/services/report";
import { Card, PageHeader } from "@/components/ui";
import { ReceiptForm } from "./receipt-form";

export const metadata: Metadata = { title: "Lập phiếu thu" };

export default async function NewPaymentPage() {
  const session = await requirePageRole(ACTION_ROLES.paymentWrite);
  const [members, debts, assumed] = await Promise.all([
    db.member.findMany({ select: { id: true, code: true, fullName: true, phone: true }, orderBy: { fullName: "asc" } }),
    debtList(),
    db.payment.findMany({ where: ASSUMED_PAYMENT, select: { memberId: true }, distinct: ["memberId"] }),
  ]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Lập phiếu thu" subtitle="Thu tiền khách còn nợ. Tìm khách, chọn gói, nhập số tiền; lưu xong app mở phiếu để in." />
      <Card>
        <ReceiptForm
          members={members}
          debts={debts.reverse().map((d) => ({ id: d.id, code: d.code, memberId: d.memberId, packageName: d.packageName, since: fmtDate(d.startDate), finalAmount: d.finalAmount, paid: d.paid, debt: d.debt }))}
          assumed={assumed.map((p) => p.memberId)}
          canSell={(ACTION_ROLES.subscriptionWrite as readonly string[]).includes(session.role)}
          requestKey={randomUUID()}
        />
      </Card>
    </div>
  );
}
