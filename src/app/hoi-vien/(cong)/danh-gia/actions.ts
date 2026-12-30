"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formObject, oneOf, run, zId, zOptText, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { MEMBER_ACTOR } from "@/lib/constants";
import { requireMember } from "@/lib/member-auth";
import { audit } from "@/lib/services/audit";
import { FEEDBACK_KINDS, submitFeedback, type FeedbackKind } from "@/lib/services/feedback";

// Chưa chấm sao nào thì trình duyệt không gửi ô đó
const zStars = (what: string) => z.preprocess((v) => Number(v ?? 0), z.number().int().min(1, `Chọn số sao cho ${what}`).max(5));
const schema = z.object({ sessionRating: zStars("buổi tập"), trainerRating: zStars("người dạy"), comment: zOptText.optional() });

/** BR-40. Nhật ký chỉ ghi việc gửi, không chép điểm và nhận xét. */
export async function feedbackAction(kind: FeedbackKind, id: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const m = await requireMember();
    const d = schema.parse(formObject(fd));
    const f = await submitFeedback({ memberId: m.id, kind: oneOf(kind, FEEDBACK_KINDS), id: zId("buổi tập").parse(id), ...d, comment: d.comment ?? null });
    await audit({ userId: null, username: m.code, role: MEMBER_ACTOR }, "FEEDBACK", "Feedback", f.id, `${m.code} gửi đánh giá buổi tập`, undefined, await clientIp());
    return "Đã gửi đánh giá. Cảm ơn anh/chị";
  });
  revalidatePath("/hoi-vien", "layout");
  return res;
}
