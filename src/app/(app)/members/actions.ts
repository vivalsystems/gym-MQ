"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zOptText, zText, type ActionState } from "@/lib/action";
import { parseDateInput } from "@/lib/dates";
import { nextCode } from "@/lib/services/codes";

const schema = z.object({
  fullName: zText("họ tên", 2),
  phone: z.string().trim().regex(/^0\d{9}$/, "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0"),
  gender: zOptText,
  birthDate: zOptText,
  email: z.preprocess((v) => (v === "" ? null : v), z.email("Email không hợp lệ").nullable()),
  address: zOptText,
  note: zOptText,
});

function toData(d: z.infer<typeof schema>) {
  return { ...d, birthDate: d.birthDate ? parseDateInput(d.birthDate) : null };
}

export async function createMember(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = 0;
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.memberWrite);
    const data = toData(schema.parse(formObject(fd)));
    const m = await db.$transaction(async (tx) => tx.member.create({ data: { ...data, code: await nextCode(tx, "member") } }));
    id = m.id;
  });
  if (res.error) return res;
  revalidatePath("/members");
  redirect(`/members/${id}`);
}

export async function updateMember(id: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.memberWrite);
    const data = toData(schema.parse(formObject(fd)));
    await db.member.update({ where: { id }, data: { ...data, status: fd.get("status") === "INACTIVE" ? "INACTIVE" : "ACTIVE" } });
  });
  if (res.error) return res;
  revalidatePath("/members");
  redirect(`/members/${id}`);
}
