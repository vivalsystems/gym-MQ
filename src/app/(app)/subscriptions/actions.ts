"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zDate, zId, zMoney, zOptId, zOptText, type ActionState } from "@/lib/action";
import { parseDateInput, parseDateTimeInput } from "@/lib/dates";
import { cancelSubscription, createSubscription } from "@/lib/services/subscription";
import { createPayment, voidPayment } from "@/lib/services/payment";
import { createPtSession } from "@/lib/services/schedule";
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
});

export async function createSubscriptionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = 0;
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.subscriptionWrite);
    const d = createSchema.parse(formObject(fd));
    const sub = await createSubscription({ ...d, startDate: parseDateInput(d.startDate), receivedById: s.employeeId });
    id = sub.id;
  });
  if (res.error) return res;
  revalidatePath("/subscriptions");
  redirect(`/subscriptions/${id}`);
}

const paySchema = z.object({
  amount: zMoney("Số tiền"),
  method: z.enum(["CASH", "TRANSFER", "CARD"]),
  note: zOptText,
});

export async function addPaymentAction(subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.paymentWrite);
    const d = paySchema.parse(formObject(fd));
    const p = await createPayment({ subscriptionId, ...d, paidAt: new Date(), receivedById: s.employeeId });
    return `Đã lập phiếu thu ${p.code}`;
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  revalidatePath("/debts");
  return res;
}

export async function voidPaymentAction(paymentId: number, path: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.paymentVoid);
    await voidPayment(paymentId, String(fd.get("reason") ?? ""));
    return "Đã hủy phiếu thu";
  });
  revalidatePath(path);
  return res;
}

export async function cancelSubscriptionAction(id: number, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.subscriptionWrite);
    await cancelSubscription(id);
    return "Đã hủy đăng ký";
  });
  revalidatePath(`/subscriptions/${id}`);
  return res;
}

export async function schedulePtAction(subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.ptSchedule);
    const startAt = String(fd.get("startAt") ?? "");
    assertBiz(startAt, "Chọn thời gian buổi tập");
    await createPtSession({ subscriptionId, startAt: parseDateTimeInput(startAt), durationMin: Number(fd.get("durationMin") || 60) });
    return "Đã xếp lịch PT";
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  revalidatePath("/pt");
  return res;
}
