"use server";

import { revalidatePath } from "next/cache";
import { run, zId, type ActionState } from "@/lib/action";
import { logAction } from "@/lib/audit-log";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { skipReply, staffReply } from "@/lib/services/contact";

/** BR-39: lễ tân hoặc quản lý xử lý một tin. `seenId` là tin cuối đang hiện trên màn hình. */
async function handle(id: number, what: string, done: string, fn: (id: number, name: string) => Promise<void>): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.contactReply);
    const tid = zId("tin").parse(id);
    await fn(tid, s.fullName);
    await logAction(s, "REPLY", "ContactThread", tid, `${what} tin hội viên #${tid}`);
    return done;
  });
  revalidatePath("/tin-hoi-vien", "layout");
  return res;
}

export async function replyAction(id: number, seenId: number, _: ActionState, fd: FormData) {
  return handle(id, "Trả lời", "Đã gửi trả lời cho hội viên", (tid, name) => staffReply(tid, name, String(fd.get("body") ?? ""), Number(seenId)));
}
export async function skipAction(id: number, seenId: number, _: ActionState) {
  return handle(id, "Không cần trả lời thêm", "Đã bỏ khỏi danh sách chờ", (tid) => skipReply(tid, Number(seenId)));
}
