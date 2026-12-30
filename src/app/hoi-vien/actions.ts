"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { formObject, run, zId, zText, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { MEMBER_ACTOR } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { endMemberSession, requireMember, startMemberSession } from "@/lib/member-auth";
import { audit } from "@/lib/services/audit";
import { findMemberByKeyword } from "@/lib/services/checkin";
import { assertBiz } from "@/lib/services/errors";
import { loginBlocked } from "@/lib/services/login-guard";
import { activatePortal, verifyPortalLogin } from "@/lib/services/portal-account";
import { selfBookClass, selfCancelBooking } from "@/lib/services/schedule";

const actor = (code: string) => ({ userId: null, username: code, role: MEMBER_ACTOR });

/** Đăng nhập và kích hoạt dùng chung bộ đếm chống dò của BR-26, khóa theo mã hội viên (gõ mã hay SĐT đều tính chung). */
async function guarded<T extends { memberId: number; member: { code: string } }>(
  keyword: string,
  wrong: string,
  success: { action: "LOGIN" | "ACTIVATE"; summary: string },
  attempt: () => Promise<T | null>,
) {
  const ip = await clientIp();
  const key = (await findMemberByKeyword(keyword))?.code ?? keyword.toUpperCase().slice(0, 50);
  const guard = await loginBlocked(key, ip, new Date(), "MemberAccount");
  if (guard.blocked) {
    await audit(actor(key), "LOGIN_BLOCKED", "MemberAccount", key, `Chặn đăng nhập cổng hội viên do sai nhiều lần: ${key}`, undefined, ip);
    assertBiz(false, `Sai quá nhiều lần. Vui lòng thử lại sau ${guard.minutes} phút hoặc liên hệ lễ tân.`);
  }
  const acc = await attempt();
  if (!acc) {
    await audit(actor(key), "LOGIN_FAIL", "MemberAccount", key, `Đăng nhập cổng hội viên thất bại: ${key}`, undefined, ip);
    assertBiz(false, wrong);
  }
  await audit(actor(acc.member.code), success.action, "MemberAccount", acc.member.code, success.summary, undefined, ip);
  return acc;
}

const loginSchema = z.object({ keyword: zText("mã hội viên hoặc số điện thoại"), password: z.string().min(1, "Nhập mật khẩu") });

export async function memberLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const d = loginSchema.parse(formObject(fd));
    const acc = await guarded(d.keyword, "Sai thông tin đăng nhập, hoặc tài khoản chưa được duyệt hay kích hoạt", { action: "LOGIN", summary: "Đăng nhập cổng hội viên" }, () =>
      verifyPortalLogin(d.keyword, d.password),
    );
    await startMemberSession(acc);
  });
  if (res.error) return res;
  redirect("/hoi-vien");
}

const activateSchema = z.object({
  keyword: zText("mã hội viên hoặc số điện thoại"),
  code: zText("mã kích hoạt"),
  password: z.string(),
  confirm: z.string(),
});

export async function activateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const d = activateSchema.parse(formObject(fd));
    assertBiz(d.password === d.confirm, "Hai lần nhập mật khẩu không khớp");
    const acc = await guarded(d.keyword, "Mã hội viên hoặc mã kích hoạt không đúng, hoặc mã đã hết hạn", { action: "ACTIVATE", summary: "Kích hoạt cổng hội viên" }, () =>
      activatePortal(d.keyword, d.code, d.password),
    );
    await startMemberSession(acc);
  });
  if (res.error) return res;
  redirect("/hoi-vien");
}

export async function memberLogoutAction() {
  await endMemberSession();
  redirect("/hoi-vien/dang-nhap");
}

export async function selfBookAction(sessionId: number, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const m = await requireMember();
    const id = zId("buổi lớp").parse(sessionId);
    await selfBookClass(id, m.id);
    await audit(actor(m.code), "BOOK", "ClassBooking", id, `${m.code} tự đặt chỗ buổi lớp #${id}`, undefined, await clientIp());
    return "Đã đặt chỗ. Xem lại ở Trang chính, phần Lịch sắp tới";
  });
  revalidatePath("/hoi-vien", "layout");
  return res;
}

export async function selfCancelAction(bookingId: number, _: ActionState): Promise<ActionState> {
  const res = await run(async () => {
    const m = await requireMember();
    const b = await selfCancelBooking(zId("lượt đặt chỗ").parse(bookingId), m.id);
    await audit(actor(m.code), "CANCEL", "ClassBooking", b.sessionId, `${m.code} tự hủy chỗ buổi lớp #${b.sessionId} lúc ${fmtDateTime(b.session.startAt)}`, undefined, await clientIp());
    return "Đã hủy chỗ";
  });
  revalidatePath("/hoi-vien", "layout");
  return res;
}
