"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zOptText, zText, zId, type ActionState } from "@/lib/action";
import { parseDateInput } from "@/lib/dates";
import { fmtDateTime } from "@/lib/format";
import { normalizePhone } from "@/lib/phone";
import { siteOrigin } from "@/lib/origin";
import { getSetting } from "@/lib/settings";
import { nextCode } from "@/lib/services/codes";
import { issueActivationCode, setPortalActive } from "@/lib/services/portal-account";

const schema = z.object({
  fullName: zText("họ tên", 2),
  phone: z.string().transform(normalizePhone).pipe(z.string().regex(/^0\d{9}$/, "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0")),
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
    const s = await requireRole(ACTION_ROLES.memberWrite);
    const data = toData(schema.parse(formObject(fd)));
    const m = await db.$transaction(async (tx) => tx.member.create({ data: { ...data, code: await nextCode(tx, "member") } }));
    id = m.id;
    await logAction(s, "CREATE", "Member", m.code, `Thêm hội viên ${m.code} ${m.fullName}`);
  });
  if (res.error) return res;
  revalidatePath("/members");
  redirect(`/members/${id}`);
}

export async function updateMember(id: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.memberWrite);
    const data = toData(schema.parse(formObject(fd)));
    const m = await db.member.update({ where: { id }, data: { ...data, status: fd.get("status") === "INACTIVE" ? "INACTIVE" : "ACTIVE" } });
    await logAction(s, "UPDATE", "Member", m.code, `Sửa hồ sơ hội viên ${m.code}`);
  });
  if (res.error) return res;
  revalidatePath("/members");
  redirect(`/members/${id}`);
}

/** BR-28: cấp mã kích hoạt cổng hội viên. Mã chỉ hiện một lần trong kết quả trả về, không ghi vào nhật ký. */
export async function issuePortalCodeAction(memberId: number, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.portalAccountWrite);
    const r = await issueActivationCode(zId("hội viên").parse(memberId));
    await logAction(s, "ISSUE_CODE", "MemberAccount", r.memberCode, `Cấp mã kích hoạt cổng hội viên cho ${r.memberCode}`);
    const code = `${r.code.slice(0, 4)} ${r.code.slice(4)}`;
    const until = fmtDateTime(r.expiresAt);
    const gym = await getSetting("GYM_NAME").catch(() => "Phòng gym");
    return {
      ok: `Mã kích hoạt: ${code} (dùng một lần, đến ${until})`,
      copy: `${gym}: anh/chị mở ${await siteOrigin()}/hoi-vien/kich-hoat, nhập mã hội viên ${r.memberCode} và mã kích hoạt ${code} để đặt mật khẩu. Mã dùng một lần, đến ${until}.`,
    };
  });
  revalidatePath(`/members/${memberId}`);
  return res;
}

export async function setPortalActiveAction(memberId: number, active: boolean, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireRole(ACTION_ROLES.portalAccountWrite);
    const id = zId("hội viên").parse(memberId);
    const on = active === true; // tham số .bind do trình duyệt gửi lên (ADR-006)
    await setPortalActive(id, on);
    const m = await db.member.findUniqueOrThrow({ where: { id } });
    await logAction(s, on ? "UNLOCK" : "LOCK", "MemberAccount", m.code, `${on ? "Mở khóa" : "Khóa"} cổng hội viên của ${m.code}`);
    return on ? "Đã mở khóa" : "Đã khóa";
  });
  revalidatePath(`/members/${memberId}`);
  return res;
}
