import type { Tx } from "../db";
import { periodOf } from "../dates";
import { getNumber } from "../settings";
import { ASSUMED_METHOD } from "../constants";
import { nextCode } from "./codes";
import { assertBiz } from "./errors";
import { isUniqueViolation, lockRow, runTx } from "./concurrency";

/** Phiếu tính vào doanh thu thực thu (BR-17): hợp lệ và có tiền thật, không gồm phiếu giả định (BR-37). */
export const REAL_PAYMENT = { status: "VALID", method: { not: ASSUMED_METHOD } };
export const ASSUMED_PAYMENT = { status: "VALID", method: ASSUMED_METHOD };

export type CreatePaymentInput = {
  subscriptionId: number;
  amount: number;
  method: string;
  paidAt: Date;
  receivedById: number | null;
  note?: string | null;
  /** Khóa chống gửi lặp do form sinh (BR-24). Bỏ trống với phiếu thu tạo trong code (thu khi đăng ký). */
  requestKey?: string | null;
};

export type PaymentResult = Awaited<ReturnType<Tx["payment"]["create"]>> & { replayed?: boolean };

/**
 * Lập phiếu thu + sinh hoa hồng sale trong cùng transaction. BR-04, BR-12, BR-23, BR-24
 * - Khóa dòng đăng ký trước khi cộng "đã thu": hai lần thu đồng thời không vượt công nợ (BR-23).
 * - Cùng requestKey: trả lại phiếu đã lập, không lập phiếu thứ hai (BR-24).
 */
export async function createPaymentTx(tx: Tx, input: CreatePaymentInput): Promise<PaymentResult> {
  await lockRow(tx, "subscription", input.subscriptionId);
  if (input.requestKey) {
    const existed = await tx.payment.findUnique({ where: { requestKey: input.requestKey } });
    if (existed) {
      assertBiz(
        existed.subscriptionId === input.subscriptionId && existed.amount === input.amount && existed.method === input.method,
        "Khóa gửi đã dùng cho một phiếu thu khác. Tải lại trang rồi nhập lại.",
      );
      return { ...existed, replayed: true };
    }
  }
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
      requestKey: input.requestKey ?? null,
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

export async function createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
  try {
    return await runTx((tx) => createPaymentTx(tx, input));
  } catch (e) {
    // Hai yêu cầu cùng khóa nhưng khác đăng ký chạy song song: CSDL chặn bằng UNIQUE(requestKey), đọc lại phiếu đã lập.
    if (input.requestKey && isUniqueViolation(e, "requestKey")) {
      return runTx((tx) => createPaymentTx(tx, input));
    }
    throw e;
  }
}

/** Hủy phiếu thu có lưu vết. BR-04a */
export async function voidPayment(id: number, reason: string) {
  assertBiz(reason.trim().length >= 5, "Nhập lý do hủy (tối thiểu 5 ký tự)");
  return runTx(async (tx) => {
    const head = await tx.payment.findUnique({ where: { id }, select: { subscriptionId: true } });
    assertBiz(head, "Không tìm thấy phiếu thu");
    // Cùng thứ tự khóa với createPaymentTx (đăng ký trước) để không tạo deadlock (BR-23)
    await lockRow(tx, "subscription", head.subscriptionId);
    const p = await tx.payment.findUniqueOrThrow({ where: { id }, include: { commissions: true } });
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
