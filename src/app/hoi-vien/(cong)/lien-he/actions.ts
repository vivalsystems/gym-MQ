"use server";

import { revalidatePath } from "next/cache";
import { oneOf, run, zId, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { CONTACT_KINDS, CONTACT_KIND_LABEL, MEMBER_ACTOR } from "@/lib/constants";
import { getMember, requireMember } from "@/lib/member-auth";
import { hit } from "@/lib/rate-limit";
import { audit } from "@/lib/services/audit";
import { createContact, markRepliesSeen, memberReply } from "@/lib/services/contact";
import { assertBiz } from "@/lib/services/errors";

type Member = Awaited<ReturnType<typeof requireMember>>;

/** Nhật ký chỉ ghi ai gửi, loại việc; nội dung tin nằm trong cuộc trao đổi, không chép sang nhật ký. */
async function send(fn: (m: Member) => Promise<{ id: number; what: string }>): Promise<ActionState> {
  const res = await run(async () => {
    const m = await requireMember();
    assertBiz(hit(`lien-he:${m.id}`, 20, 15 * 60_000), "Anh/chị gửi hơi nhanh, vui lòng thử lại sau 15 phút");
    const { id, what } = await fn(m);
    await audit({ userId: null, username: m.code, role: MEMBER_ACTOR }, "CREATE", "ContactThread", id, `${m.code} ${what}`, undefined, await clientIp());
    return "Đã gửi. Phòng gym trả lời ngay tại mục này.";
  });
  revalidatePath("/hoi-vien", "layout");
  return res;
}
const text = (fd: FormData) => String(fd.get("body") ?? "");

export async function sendContactAction(_: ActionState, fd: FormData) {
  return send(async (m) => {
    const kind = oneOf(fd.get("kind"), CONTACT_KINDS);
    const t = await createContact({ memberId: m.id, actorName: m.fullName, kind, body: text(fd) });
    return { id: t.id, what: `nhắn phòng gym: ${CONTACT_KIND_LABEL[kind]}` };
  });
}

export async function memberReplyAction(id: number, _: ActionState, fd: FormData) {
  return send(async (m) => {
    const tid = zId("tin").parse(id);
    await memberReply(tid, m, text(fd));
    return { id: tid, what: `nhắn thêm ở tin #${tid}` };
  });
}

export async function seenAction() {
  const m = await getMember();
  if (m) await markRepliesSeen(m.id);
}
