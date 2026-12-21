"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zDate, zId, zMoney, zOptId, zOptText, zRequestKey, type ActionState } from "@/lib/action";
import { parseDateInput, parseDateTimeInput } from "@/lib/dates";
import { cancelSubscription, createSubscription } from "@/lib/services/subscription";
import { createPayment, voidPayment } from "@/lib/services/payment";
import { createPtSession } from "@/lib/services/schedule";
import { createFreeze, endFreeze } from "@/lib/services/freeze";
import { assertBiz } from "@/lib/services/errors";

const createSchema = z.object({
  memberId: zId("hội viên"),
  packageId: zId("gói tập"),
  startDate: zDate("ngày bắt đầu"),
  discount: zMoney("Giảm giá"),
  saleEmployeeId: zOptId,
  trainerId: zOptId,
  initialPayment: zMoney("Số tiền thu ngay"),
  paymentMethod: z.enum(["CASH", "TRANSFER", "CARD"]),
  requestKey: zRequestKey,
});

export async function createSubscriptionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = 0;
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.subscriptionWrite);
    const d = createSchema.parse(formObject(fd));
    const sub = await createSubscription({ ...d, startDate: parseDateInput(d.startDate), receivedById: s.employeeId });
    id = sub.id;
    if ("replayed" in sub) return; // gửi lặp: đăng ký đã tạo ở lần trước, chỉ chuyển trang
    await logAction(s, "CREATE", "Subscription", sub.code, `Đăng ký gói ${sub.code}, thành tiền ${sub.finalAmount} đ`, { initialPayment: d.initialPayment });
  });
  if (res.error) return res;
  revalidatePath("/subscriptions");
  redirect(`/subscriptions/${id}`);
}

const paySchema = z.object({
  amount: zMoney("Số tiền"),
  method: z.enum(["CASH", "TRANSFER", "CARD"]),
  note: zOptText,
  requestKey: zRequestKey,
});

export async function addPaymentAction(subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.paymentWrite);
    const d = paySchema.parse(formObject(fd));
    const p = await createPayment({ subscriptionId, ...d, paidAt: new Date(), receivedById: s.employeeId });
    if (p.replayed) return `Phiếu thu ${p.code} đã được lập từ lần gửi trước, không lập thêm`;
    await logAction(s, "CREATE", "Payment", p.code, `Lập phiếu thu ${p.code}: ${p.amount} đ`, { subscriptionId, method: d.method });
    return `Đã lập phiếu thu ${p.code}`;
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  revalidatePath("/debts");
  return res;
}

export async function voidPaymentAction(paymentId: number, path: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.paymentVoid);
    const reason = String(fd.get("reason") ?? "");
    const p = await voidPayment(paymentId, reason);
    await logAction(s, "VOID", "Payment", p.code, `Hủy phiếu thu ${p.code}`, { reason });
    return "Đã hủy phiếu thu";
  });
  revalidatePath(path);
  return res;
}

export async function cancelSubscriptionAction(id: number, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.subscriptionWrite);
    await cancelSubscription(id);
    await logAction(s, "CANCEL", "Subscription", id, `Hủy đăng ký #${id}`);
    return "Đã hủy đăng ký";
  });
  revalidatePath(`/subscriptions/${id}`);
  return res;
}

export async function schedulePtAction(subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.ptSchedule);
    const startAt = String(fd.get("startAt") ?? "");
    assertBiz(startAt, "Chọn thời gian buổi tập");
    await createPtSession({ subscriptionId, startAt: parseDateTimeInput(startAt), durationMin: Number(fd.get("durationMin") || 60) });
    await logAction(s, "CREATE", "PtSession", null, `Xếp lịch PT cho đăng ký #${subscriptionId} lúc ${startAt}`);
    return "Đã xếp lịch PT";
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  revalidatePath("/pt");
  return res;
}

const freezeSchema = z.object({
  fromDate: zDate("ngày bắt đầu bảo lưu"),
  days: z.coerce.number({ message: "Số ngày phải là số" }).int("Số ngày phải là số nguyên").positive("Số ngày phải lớn hơn 0"),
  reason: z.string().trim().min(3, "Nhập lý do bảo lưu"),
});

export async function createFreezeAction(subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.freezeWrite);
    const d = freezeSchema.parse(formObject(fd));
    const f = await createFreeze({ subscriptionId, fromDate: parseDateInput(d.fromDate), days: d.days, reason: d.reason, createdById: s.userId });
    await logAction(s, "FREEZE", "Subscription", subscriptionId, `Bảo lưu đăng ký #${subscriptionId} ${d.days} ngày từ ${d.fromDate}`, { freezeId: f.id, reason: d.reason });
    return `Đã bảo lưu ${d.days} ngày, ngày kết thúc gói lùi tương ứng`;
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  return res;
}

export async function endFreezeAction(freezeId: number, subscriptionId: number, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.freezeWrite);
    const refund = await endFreeze(freezeId);
    await logAction(s, "UNFREEZE", "Subscription", subscriptionId, `Kết thúc bảo lưu #${freezeId}, trả lại ${refund} ngày`);
    return `Đã kết thúc bảo lưu, trả lại ${refund} ngày chưa dùng`;
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  return res;
}
