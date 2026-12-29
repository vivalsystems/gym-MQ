import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { MemberAuthFrame } from "@/components/member-frame";
import { Field, inputCls } from "@/components/ui";
import { getMember } from "@/lib/member-auth";
import { getSetting } from "@/lib/settings";
import { memberLoginAction } from "../actions";

export const metadata: Metadata = { title: "Cổng hội viên - Đăng nhập" };

/** SC24: hội viên đăng nhập cổng. */
export default async function MemberLoginPage() {
  if (await getMember()) redirect("/hoi-vien");
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  return (
    <MemberAuthFrame
      gymName={gymName}
      title="Đăng nhập"
      subtitle="Xem gói tập, đặt lớp và lấy mã QR check-in"
      footer={<>
        <Link href="/hoi-vien/kich-hoat" className="block font-medium text-brand-600 hover:text-brand-700">Quên mật khẩu hoặc chưa có mật khẩu: nhập mã lễ tân cấp</Link>
        <Link href="/dang-ky" className="block text-slate-500 hover:text-slate-700">Chưa là hội viên: đăng ký trực tuyến</Link>
        <Link href="/tu-van" className="block text-slate-500 hover:text-slate-700">Hỏi đáp gói tập, lịch lớp</Link>
      </>}
    >
      <ActionForm action={memberLoginAction} submitLabel="Đăng nhập" block>
        <Field label="Mã hội viên hoặc số điện thoại">
          <input name="keyword" className={inputCls} autoComplete="username" autoCapitalize="characters" placeholder="HV0001" />
        </Field>
        <Field label="Mật khẩu">
          <input name="password" type="password" className={inputCls} autoComplete="current-password" />
        </Field>
      </ActionForm>
    </MemberAuthFrame>
  );
}
