import { db, type Tx } from "../db";
import { addDays, startOfDay, today } from "../dates";
import { getNumber } from "../settings";
import { nextCode } from "./codes";
import { assertBiz } from "./errors";
import { createPaymentTx } from "./payment";

/** Tổng đã thu (chỉ phiếu VALID) của một đăng ký. BR-04 */
export async function paidAmount(subscriptionId: number, client: Tx | typeof db = db) {
  const agg = await client.payment.aggregate({
    where: { subscriptionId, status: "VALID" },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/** Tổng đã thu theo nhiều đăng ký: Map<subscriptionId, đã thu>. */
export async function paidMap(ids: number[], client: Tx | typeof db = db) {
  const rows = await client.payment.groupBy({
    by: ["subscriptionId"],
    where: { subscriptionId: { in: ids }, status: "VALID" },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.subscriptionId, r._sum.amount ?? 0]));
}

/** BR-05: đăng ký ACTIVE quá ngày kết thúc -> EXPIRED. Gọi trước khi đọc danh sách. */
export async function syncSubscriptionStatuses(client: Tx | typeof db = db) {
  await client.subscription.updateMany({
    where: { status: "ACTIVE", endDate: { lt: today() } },
    data: { status: "EXPIRED" },
  });
}

export type CreateSubscriptionInput = {
  memberId: number;
  packageId: number;
  startDate: Date;
  discount: number;
  saleEmployeeId: number | null;
  trainerId: number | null;
  initialPayment: number;
  paymentMethod: string;
  receivedById: number | null;
  createdAt?: Date; // dùng cho dữ liệu mẫu
};

export async function createSubscriptionTx(tx: Tx, input: CreateSubscriptionInput) {
  const member = await tx.member.findUnique({ where: { id: input.memberId } });
  assertBiz(member && member.status === "ACTIVE", "Hội viên không tồn tại hoặc đã ngừng hoạt động");
  const pkg = await tx.package.findUnique({ where: { id: input.packageId } });
  assertBiz(pkg && pkg.isActive, "Gói tập không tồn tại hoặc đã ngừng bán");

  const maxRate = await getNumber("MAX_DISCOUNT_RATE", input.startDate, tx);
  assertBiz(input.discount >= 0, "Giảm giá không được âm");
  assertBiz(
    input.discount <= Math.round(pkg.price * maxRate),
    `Giảm giá tối đa ${Math.round(maxRate * 100)}% giá niêm yết`,
  );
  if (pkg.type === "PT") assertBiz(input.trainerId, "Gói PT bắt buộc chọn huấn luyện viên");

  const finalAmount = pkg.price - input.discount; // BR-03
  assertBiz(input.initialPayment >= 0 && input.initialPayment <= finalAmount, "Số tiền thu ngay không hợp lệ");

  const startDate = startOfDay(input.startDate);
  const sub = await tx.subscription.create({
    data: {
      code: await nextCode(tx, "subscription"),
      memberId: input.memberId,
      packageId: pkg.id,
      startDate,
      endDate: addDays(startDate, pkg.durationDays - 1), // BR-01
      sessionsTotal: pkg.type === "PT" ? pkg.sessions : null, // BR-02
      listPrice: pkg.price,
      discount: input.discount,
      finalAmount,
      saleEmployeeId: input.saleEmployeeId,
      trainerId: pkg.type === "PT" ? input.trainerId : null,
      createdAt: input.createdAt,
    },
  });

  if (input.initialPayment > 0) {
    await createPaymentTx(tx, {
      subscriptionId: sub.id,
      amount: input.initialPayment,
      method: input.paymentMethod,
      paidAt: input.createdAt ?? new Date(),
      receivedById: input.receivedById,
      note: "Thu khi đăng ký",
    });
  }
  return sub;
}

export function createSubscription(input: CreateSubscriptionInput) {
  return db.$transaction((tx) => createSubscriptionTx(tx, input));
}

export async function cancelSubscription(id: number) {
  return db.$transaction(async (tx) => {
    const paid = await paidAmount(id, tx);
    assertBiz(paid === 0, "Đăng ký đã phát sinh thu tiền, cần hủy phiếu thu trước");
    const used = await tx.checkIn.count({ where: { subscriptionId: id } });
    assertBiz(used === 0, "Đăng ký đã có lượt check-in, không thể hủy");
    await tx.subscription.update({ where: { id }, data: { status: "CANCELLED" } });
  });
}
