"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zDate, zId, zMoney, zOptId, zOptText, zRequestKey, type ActionState } from "@/lib/action";
import { parseDateInput, parseDateTimeInput, toDateInput } from "@/lib/dates";
import { cancelSubscription, createSubscription } from "@/lib/services/subscription";
import { convertProspect } from "@/lib/services/prospect";
import { createPayment, voidPayment } from "@/lib/services/payment";
import { createPtSession, movePtSession } from "@/lib/services/schedule";
import { planMessage, scheduleOptions, setFixedSchedule, type PlanResult } from "@/lib/services/pt-schedule";
import { describePattern, patternFromForm } from "@/lib/pt-pattern";
import { chosenTrainer, proposalFromForm, slotSearch } from "@/lib/pt-form";
import type { SlotSearch } from "@/components/pt-slot-picker";
import { fmtDateTime } from "@/lib/format";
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

/** Lập gói từ khách tiềm năng (BR-41): không có ô hội viên và ô nhân viên tư vấn, máy chủ tự lấy. */
const fromProspectSchema = createSchema.omit({ memberId: true, saleEmployeeId: true }).extend({ prospectId: zId("khách"), existingMemberId: zOptId });

export async function createSubscriptionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = 0;
  let blocked = "";
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.subscriptionWrite);
    const ptPattern = fd.get("fixedSchedule") ? patternFromForm(fd) : null;
    if (fd.has("prospectId")) {
      const d = fromProspectSchema.parse(formObject(fd));
      const r = await convertProspect({ ...d, startDate: parseDateInput(d.startDate), receivedById: s.employeeId, ptPattern });
      id = r.sub.id;
      if (r.replayed) return;
      if (r.created) await logAction(s, "CREATE", "Member", r.member.code, `Thêm hội viên ${r.member.code} từ khách tiềm năng #${d.prospectId}`);
      if (r.reactivated) await logAction(s, "UPDATE", "Member", r.member.code, `Mở lại hồ sơ ${r.member.code} khi lập gói từ khách tiềm năng #${d.prospectId}`);
      await logSale(r.sub, d.initialPayment);
      return;
    }
    const d = createSchema.parse(formObject(fd));
    const sub = await createSubscription({ ...d, startDate: parseDateInput(d.startDate), receivedById: s.employeeId, ptPattern });
    id = sub.id;
    if ("replayed" in sub) return; // gửi lặp: đăng ký đã tạo ở lần trước, chỉ chuyển trang
    await logSale(sub, d.initialPayment);

    async function logSale(sub: { code: string; finalAmount: number; plan: PlanResult | null }, initialPayment: number) {
      await logAction(s, "CREATE", "Subscription", sub.code, `Đăng ký gói ${sub.code}, thành tiền ${sub.finalAmount} đ`, { initialPayment });
      if (ptPattern && sub.plan) {
        await logAction(s, "SCHEDULE", "Subscription", sub.code, `Lịch PT cố định ${sub.code}: ${describePattern(ptPattern)}. ${planMessage(sub.plan)}`);
        blocked = sub.plan.blocked.map((b) => toDateInput(b.at)).join("_");
      }
    }
  });
  if (res.error) return res;
  revalidatePath("/", "layout"); // số việc trên menu cũng đổi khi khách tiềm năng thành hội viên
  redirect(`/subscriptions/${id}${blocked ? `?vuong=${blocked}` : ""}`);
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
    const next = { label: `In phiếu thu ${p.code} cho khách`, href: `/payments/${p.id}/print`, newTab: true };
    if (p.replayed) return { ok: `Phiếu thu ${p.code} đã được lập từ lần gửi trước, không lập thêm`, next };
    await logAction(s, "CREATE", "Payment", p.code, `Lập phiếu thu ${p.code}: ${p.amount} đ`, { subscriptionId, method: d.method });
    return { ok: `Đã lập phiếu thu ${p.code}`, next };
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

/** Gợi ý HLV còn rảnh khi bán gói PT (chưa có đăng ký). BR-33 */
export async function saleSlotSearch(fd: FormData): Promise<SlotSearch> {
  return slotSearch(async () => {
    await requireRole(ACTION_ROLES.subscriptionWrite);
    return scheduleOptions({
      target: { packageId: zId("gói tập").parse(fd.get("packageId")), memberId: Number(fd.get("memberId")) || null },
      pattern: patternFromForm(fd),
      fromDate: parseDateInput(zDate("ngày bắt đầu").parse(fd.get("startDate"))),
      trainerId: chosenTrainer(fd),
    });
  });
}

/** Gợi ý HLV còn rảnh khi đổi khung giờ của gói đang có. */
export async function subSlotSearch(subscriptionId: number, fd: FormData): Promise<SlotSearch> {
  return slotSearch(async () => {
    await requireRole(ACTION_ROLES.ptSchedule);
    return scheduleOptions({
      target: { subscriptionId: zId("đăng ký").parse(subscriptionId) },
      pattern: patternFromForm(fd),
      fromDate: parseDateInput(zDate("ngày áp dụng").parse(fd.get("fromDate"))),
      trainerId: chosenTrainer(fd),
    });
  });
}

export async function fixedScheduleAction(subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.ptSchedule);
    const id = zId("đăng ký").parse(subscriptionId);
    const p = proposalFromForm(fd);
    const msg = planMessage(await setFixedSchedule({ subscriptionId: id, ...p }));
    await logAction(s, "SCHEDULE", "Subscription", id, `Lịch PT cố định đăng ký #${id}: ${describePattern(p.pattern)}. ${msg}`, { trainerId: p.trainerId });
    return msg;
  });
  revalidatePath(`/subscriptions/${subscriptionId}`);
  revalidatePath("/pt");
  return res;
}

export async function movePtAction(ptId: number, subscriptionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.ptSchedule);
    const startAt = String(fd.get("startAt") ?? "");
    assertBiz(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(startAt), "Chọn thời gian mới");
    const r = await movePtSession(zId("buổi PT").parse(ptId), parseDateTimeInput(startAt), subscriptionId);
    await logAction(s, "SCHEDULE", "PtSession", ptId, `Dời buổi PT #${ptId} từ ${fmtDateTime(r.from)} sang ${fmtDateTime(r.to)}`);
    return "Đã dời buổi";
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
