"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, oneOf, run, zId, zText, type ActionState } from "@/lib/action";
import { db } from "@/lib/db";
import { SUBSTITUTE_REASON_MIN, substituteTrainer, type SessionKind } from "@/lib/services/day-thay";

const schema = z.object({
  newTrainerId: zId("HLV dạy thay"),
  reason: zText(`lý do (ít nhất ${SUBSTITUTE_REASON_MIN} ký tự)`, SUBSTITUTE_REASON_MIN),
});

/** BR-27: đổi HLV cho một buổi. kind/id gắn bằng .bind nên kiểm tra lại lúc chạy (ADR-006). */
export async function substituteAction(kind: SessionKind, id: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.trainerSubstitute);
    kind = oneOf(kind, ["CLASS", "PT"] as const);
    const d = schema.parse(formObject(fd));
    const r = await substituteTrainer({ kind, id: Number(id), newTrainerId: d.newTrainerId, reason: d.reason });
    const names = await db.employee.findMany({ where: { id: { in: [r.fromTrainerId, r.toTrainerId] } }, select: { id: true, fullName: true } });
    const name = (eid: number) => names.find((n) => n.id === eid)?.fullName ?? `#${eid}`;
    const entity = kind === "CLASS" ? "ClassSession" : "PtSession";
    const summary = `${kind === "CLASS" ? "Buổi lớp" : "Buổi PT"} #${id}: ${name(r.fromTrainerId)} → ${name(r.toTrainerId)}`;
    await logAction(s, "SUBSTITUTE", entity, id, summary, { ...r, reason: d.reason });
    return r.backToOriginal ? `Đã trả buổi về HLV ban đầu ${name(r.toTrainerId)}` : `Đã chuyển cho ${name(r.toTrainerId)} dạy thay`;
  });
  revalidatePath("/day-thay");
  revalidatePath("/classes");
  revalidatePath("/pt");
  return res;
}
