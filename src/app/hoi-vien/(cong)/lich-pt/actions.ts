"use server";

import { revalidatePath } from "next/cache";
import type { SlotSearch } from "@/components/pt-slot-picker";
import { run, zDate, zId, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { MEMBER_ACTOR } from "@/lib/constants";
import { parseDateInput } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { requireMember } from "@/lib/member-auth";
import { chosenTrainer, proposalFromForm, slotSearch } from "@/lib/pt-form";
import { patternFromForm } from "@/lib/pt-pattern";
import { audit } from "@/lib/services/audit";
import { assertBiz } from "@/lib/services/errors";
import { acceptRequest, addNote, closeRequest, counterRequest, submitRequest, type Actor } from "@/lib/services/pt-request";
import { planMessage, scheduleOptions } from "@/lib/services/pt-schedule";
import { cancelPtSession } from "@/lib/services/schedule";

type Ctx = { m: Awaited<ReturnType<typeof requireMember>>; actor: Actor; owner: { memberId: number } };

/** Thao tác của hội viên: memberId lấy từ phiên và truyền xuống tầng nghiệp vụ để lọc theo chủ sở hữu (BR-25, BR-28). */
async function member(what: string, entity: string, entityId: number, fn: (c: Ctx) => Promise<string>, action = "NEGOTIATE"): Promise<ActionState> {
  const res = await run(async () => {
    const m = await requireMember();
    const msg = await fn({ m, actor: { side: "MEMBER", name: m.fullName }, owner: { memberId: m.id } });
    await audit({ userId: null, username: m.code, role: MEMBER_ACTOR }, action, entity, entityId, `${m.code} ${what}. ${msg}`, undefined, await clientIp());
    return msg;
  });
  revalidatePath("/hoi-vien", "layout");
  return res;
}
const text = (fd: FormData) => String(fd.get("note") ?? "");

/** Gợi ý HLV rảnh cho gói của chính hội viên. */
export async function memberSlotSearch(subscriptionId: number, fd: FormData): Promise<SlotSearch> {
  return slotSearch(async () => {
    const m = await requireMember();
    const id = zId("gói PT").parse(subscriptionId);
    assertBiz(await db.subscription.findFirst({ where: { id, memberId: m.id, status: "ACTIVE" }, select: { id: true } }), "Không tìm thấy gói PT");
    return scheduleOptions({
      target: { subscriptionId: id }, pattern: patternFromForm(fd), trainerId: chosenTrainer(fd),
      fromDate: parseDateInput(zDate("ngày áp dụng").parse(fd.get("fromDate"))),
    });
  });
}

export async function submitAction(subscriptionId: number, _: ActionState, fd: FormData) {
  return member("gửi yêu cầu lịch tập", "Subscription", subscriptionId, async ({ m }) => {
    await submitRequest({ memberId: m.id, subscriptionId: zId("gói PT").parse(subscriptionId), actorName: m.fullName, note: text(fd), ...proposalFromForm(fd) });
    return "Đã gửi, chờ phòng gym trả lời";
  });
}
export async function memberAcceptAction(id: number, version: number, _: ActionState) {
  return member(`đồng ý lịch tập ở yêu cầu #${id}`, "PtScheduleRequest", id, async ({ actor, owner }) =>
    planMessage(await acceptRequest(zId("yêu cầu").parse(id), actor, Number(version), null, owner)));
}
export async function memberCounterAction(id: number, version: number, _: ActionState, fd: FormData) {
  return member(`gửi lại giờ khác ở yêu cầu #${id}`, "PtScheduleRequest", id, async ({ actor, owner }) => {
    await counterRequest(zId("yêu cầu").parse(id), actor, Number(version), proposalFromForm(fd), text(fd), owner);
    return "Đã gửi, chờ phòng gym trả lời";
  });
}
export async function withdrawAction(id: number, _: ActionState) {
  return member(`rút yêu cầu lịch tập #${id}`, "PtScheduleRequest", id, async ({ actor, owner }) => {
    await closeRequest(zId("yêu cầu").parse(id), actor, null, owner);
    return "Đã rút yêu cầu";
  });
}
export async function memberNoteAction(id: number, _: ActionState, fd: FormData) {
  return member(`gửi ghi chú ở yêu cầu #${id}`, "PtScheduleRequest", id, async ({ actor, owner }) => {
    await addNote(zId("yêu cầu").parse(id), actor, text(fd), owner);
    return "Đã gửi ghi chú";
  });
}
/** BR-35: hội viên tự báo nghỉ một buổi, trước giờ tập đủ số giờ quy định. */
export async function absenceAction(ptId: number, _: ActionState) {
  return member(`báo nghỉ buổi PT #${ptId}`, "PtSession", ptId, async ({ m }) => {
    const r = await cancelPtSession(zId("buổi PT").parse(ptId), "MEMBER", { memberId: m.id });
    return `Đã báo nghỉ buổi ${fmtDateTime(r.startAt)}${r.makeupAt ? `, buổi bù ${fmtDateTime(r.makeupAt)}` : ""}`;
  }, "CANCEL");
}
