import { db, type Tx } from "../db";
import { isPostgres } from "../db-kind";
import { addDays, startOfDay, today } from "../dates";
import { getNumber } from "../settings";
import { nextCode } from "./codes";
import { assertBiz } from "./errors";
import { createPaymentTx } from "./payment";
import { isUniqueViolation, lockRow, runTx } from "./concurrency";
import { closeForCancelledSubTx } from "./pt-request";
import { applyPatternTx, type PlanResult } from "./pt-schedule";
import type { PtPattern } from "../pt-pattern";

/** Tổng đã thu (chỉ phiếu VALID) của một đăng ký. BR-04 */
export async function paidAmount(subscriptionId: number, client: Tx | typeof db = db) {
  const agg = await client.payment.aggregate({
    where: { subscriptionId, status: "VALID" },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/**
 * Số id tối đa trong một câu `IN (...)`. Mỗi CSDL giới hạn số tham số của một câu lệnh (Prisma báo P2029 khi vượt);
 * đo tải phát hiện Tổng quan, Hội viên, Công nợ lỗi khi SQLite có hơn khoảng 1.000 đăng ký (docs/adr/ADR-014).
 */
const MAX_IN = isPostgres ? 30_000 : 900;

/** Tổng đã thu theo nhiều đăng ký: Map<subscriptionId, đã thu>. Danh sách dài được chia lô theo MAX_IN. */
export async function paidMap(ids: number[], client: Tx | typeof db = db) {
  const out = new Map<number, number>();
  for (let i = 0; i < ids.length; i += MAX_IN) {
    const rows = await client.payment.groupBy({
      by: ["subscriptionId"],
      where: { subscriptionId: { in: ids.slice(i, i + MAX_IN) }, status: "VALID" },
      _sum: { amount: true },
    });
    for (const r of rows) out.set(r.subscriptionId, r._sum.amount ?? 0);
  }
  return out;
}

/**
 * BR-05, BR-18: đồng bộ trạng thái theo ngày hôm nay. Gọi trước khi đọc danh sách.
 * - ACTIVE/FROZEN quá ngày kết thúc -> EXPIRED
 * - ACTIVE có kỳ bảo lưu bao trùm hôm nay -> FROZEN; FROZEN không còn kỳ bảo lưu bao trùm -> ACTIVE
 */
export async function syncSubscriptionStatuses(client: Tx | typeof db = db) {
  const t = today();
  await client.subscription.updateMany({
    where: { status: { in: ["ACTIVE", "FROZEN"] }, endDate: { lt: t } },
    data: { status: "EXPIRED" },
  });
  const covering = { status: { not: "CANCELLED" }, fromDate: { lte: t }, toDate: { gte: t } };
  await client.subscription.updateMany({
    where: { status: "ACTIVE", freezes: { some: covering } },
    data: { status: "FROZEN" },
  });
  await client.subscription.updateMany({
    where: { status: "FROZEN", freezes: { none: covering } },
    data: { status: "ACTIVE" },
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
  /** Ghi chú trên phiếu thu đầu tiên; mặc định "Thu khi đăng ký" */
  paymentNote?: string;
  receivedById: number | null;
  createdAt?: Date; // dùng cho dữ liệu mẫu
  /** Khóa chống gửi lặp do form sinh (BR-24). */
  requestKey?: string | null;
  /** Lịch PT cố định chọn lúc bán (BR-33): phải xếp đủ số buổi trong hạn, không đủ thì không bán. */
  ptPattern?: PtPattern | null;
  /** Đăng ký trực tuyến đã sinh ra gói này (BR-36) */
  registrationId?: number | null;
};

export async function createSubscriptionTx(tx: Tx, input: CreateSubscriptionInput) {
  if (input.requestKey) {
    // BR-24: form đã gửi với khóa này -> trả lại đăng ký đã tạo (cùng hội viên, cùng gói)
    await lockRow(tx, "member", input.memberId);
    const existed = await tx.subscription.findUnique({ where: { requestKey: input.requestKey } });
    if (existed) {
      assertBiz(existed.memberId === input.memberId && existed.packageId === input.packageId, "Khóa gửi đã dùng cho đăng ký khác. Tải lại trang rồi nhập lại.");
      return { ...existed, replayed: true as const };
    }
  }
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
  assertBiz(!input.ptPattern || pkg.type === "PT", "Chỉ gói PT mới có lịch tập cố định");

  const finalAmount = pkg.price - input.discount; // BR-03
  assertBiz(input.initialPayment >= 0 && input.initialPayment <= finalAmount, "Số tiền thu ngay không hợp lệ");

  const startDate = startOfDay(input.startDate);
  const sub = await tx.subscription.create({
    data: {
      code: await nextCode(tx, "subscription"),
      memberId: input.memberId,
      packageId: pkg.id,
      // ADR-008: chụp lại thông tin gói tại thời điểm bán
      packageName: pkg.name,
      packageType: pkg.type,
      durationDays: pkg.durationDays,
      gymAccess: pkg.gymAccess, // BR-38
      classAccess: pkg.classAccess,
      startDate,
      endDate: addDays(startDate, pkg.durationDays - 1), // BR-01
      sessionsTotal: pkg.type === "PT" ? pkg.sessions : null, // BR-02
      listPrice: pkg.price,
      discount: input.discount,
      finalAmount,
      saleEmployeeId: input.saleEmployeeId,
      trainerId: pkg.type === "PT" ? input.trainerId : null,
      createdAt: input.createdAt,
      requestKey: input.requestKey ?? null,
      registrationId: input.registrationId ?? null,
    },
  });

  // BR-41: nhân viên đang chăm khách này bán được gói thì khách rời danh sách cần gọi, dù lễ tân không lập từ trang Khách tiềm năng
  if (input.saleEmployeeId) {
    await tx.prospect.updateMany({
      where: { openPhone: member.phone, ownerId: input.saleEmployeeId },
      data: { status: "WON", openPhone: null, nextCallAt: null, closedAt: input.createdAt ?? new Date(), memberId: member.id, subscriptionId: sub.id },
    });
  }

  if (input.initialPayment > 0) {
    await createPaymentTx(tx, {
      subscriptionId: sub.id,
      amount: input.initialPayment,
      method: input.paymentMethod,
      paidAt: input.createdAt ?? new Date(),
      receivedById: input.receivedById,
      note: input.paymentNote ?? "Thu khi đăng ký",
    });
  }
  let plan: PlanResult | null = null;
  if (input.ptPattern && input.trainerId) {
    plan = await applyPatternTx(tx, { subscriptionId: sub.id, pattern: input.ptPattern, trainerId: input.trainerId, fromDate: startDate, requireFull: true });
  }
  return { ...sub, plan };
}

export async function createSubscription(input: CreateSubscriptionInput) {
  try {
    return await runTx((tx) => createSubscriptionTx(tx, input));
  } catch (e) {
    if (input.requestKey && isUniqueViolation(e, "requestKey")) return runTx((tx) => createSubscriptionTx(tx, input));
    throw e;
  }
}

export async function cancelSubscription(id: number) {
  return runTx(async (tx) => {
    // BR-23: khóa đăng ký để không hủy chen giữa lúc người khác đang thu tiền / check-in
    await lockRow(tx, "subscription", id);
    const paid = await paidAmount(id, tx);
    assertBiz(paid === 0, "Đăng ký đã phát sinh thu tiền, cần hủy phiếu thu trước");
    const used = await tx.checkIn.count({ where: { subscriptionId: id } });
    assertBiz(used === 0, "Đăng ký đã có lượt check-in, không thể hủy");
    await tx.subscription.update({ where: { id }, data: { status: "CANCELLED" } });
    // Trả lại giờ của HLV: buổi PT chưa tập của gói bị hủy không còn giữ chỗ
    await tx.ptSession.updateMany({ where: { subscriptionId: id, status: "SCHEDULED" }, data: { status: "CANCELLED", note: "Hủy đăng ký gói" } });
    await closeForCancelledSubTx(tx, id);
  });
}
