import { db, type Tx } from "../db";
import { periodOf } from "../dates";
import { getNumber } from "../settings";
import { nextCode } from "./codes";
import { assertBiz } from "./errors";

export type CreatePaymentInput = {
  subscriptionId: number;
  amount: number;
  method: string;
  paidAt: Date;
  receivedById: number | null;
  note?: string | null;
};

/** Lập phiếu thu + sinh hoa hồng sale trong cùng transaction. BR-04, BR-12 */
export async function createPaymentTx(tx: Tx, input: CreatePaymentInput) {
  const sub = await tx.subscription.findUnique({ where: { id: input.subscriptionId } });
  assertBiz(sub, "Không tìm thấy đăng ký");
  assertBiz(sub.status !== "CANCELLED", "Đăng ký đã hủy, không thể thu tiền");
  assertBiz(Number.isInteger(input.amount) && input.amount > 0, "Số tiền phải là số nguyên dương");

  const agg = await tx.payment.aggregate({
    where: { subscriptionId: sub.id, status: "VALID" },
    _sum: { amount: true },
  });
  const debt = sub.finalAmount - (agg._sum.amount ?? 0);
  assertBiz(input.amount <= debt, `Số tiền vượt công nợ còn lại (${debt.toLocaleString("vi-VN")} đ)`);

  const payment = await tx.payment.create({
    data: {
      code: await nextCode(tx, "payment"),
      subscriptionId: sub.id,
      memberId: sub.memberId,
      amount: input.amount,
      method: input.method,
      paidAt: input.paidAt,
      receivedById: input.receivedById,
      note: input.note ?? null,
    },
  });

  if (sub.saleEmployeeId) {
    const rate = await getNumber("SALE_COMMISSION_RATE", input.paidAt, tx);
    await tx.commission.create({
      data: {
        employeeId: sub.saleEmployeeId,
        type: "SALE",
        period: periodOf(input.paidAt),
        baseAmount: input.amount,
        rate,
        amount: Math.round(input.amount * rate),
        paymentId: payment.id,
      },
    });
  }
  return payment;
}

export function createPayment(input: CreatePaymentInput) {
  return db.$transaction((tx) => createPaymentTx(tx, input));
}

/** Hủy phiếu thu có lưu vết. BR-04a */
export async function voidPayment(id: number, reason: string) {
  assertBiz(reason.trim().length >= 5, "Nhập lý do hủy (tối thiểu 5 ký tự)");
  return db.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id }, include: { commissions: true } });
    assertBiz(p, "Không tìm thấy phiếu thu");
    assertBiz(p.status === "VALID", "Phiếu thu đã bị hủy trước đó");
    for (const c of p.commissions) {
      const payroll = await tx.payroll.findUnique({ where: { period: c.period } });
      assertBiz(
        !payroll || payroll.status !== "APPROVED",
        `Bảng lương kỳ ${c.period} đã duyệt, không thể hủy phiếu thu này`,
      );
    }
    await tx.commission.deleteMany({ where: { paymentId: id } });
    return tx.payment.update({
      where: { id },
      data: { status: "VOID", voidReason: reason.trim(), voidedAt: new Date() },
    });
  });
}
