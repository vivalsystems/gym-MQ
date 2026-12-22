import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ActionForm } from "@/components/action-form";
import { MemberAuthFrame } from "@/components/member-frame";
import { Field, inputCls } from "@/components/ui";
import { PASSWORD_MIN } from "@/lib/services/portal-account";
import { getSetting } from "@/lib/settings";
import { activateAction } from "../actions";

export const metadata: Metadata = { title: "Cổng hội viên - Kích hoạt" };

/** SC25: kích hoạt tài khoản hoặc đặt lại mật khẩu bằng mã lễ tân cấp. */
export default async function MemberActivatePage() {
  await connection(); // đọc tham số lúc chạy, không đóng băng lúc build
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  return (
    <MemberAuthFrame
      gymName={gymName}
      title="Kích hoạt tài khoản"
      subtitle="Lễ tân cấp mã kích hoạt 8 chữ số tại quầy, mỗi mã dùng một lần"
      footer={<Link href="/hoi-vien/dang-nhap" className="block font-medium text-brand-600 hover:text-brand-700">Đã có mật khẩu: đăng nhập</Link>}
    >
      <ActionForm action={activateAction} submitLabel="Kích hoạt" block>
        <Field label="Mã hội viên hoặc số điện thoại">
          <input name="keyword" className={inputCls} autoComplete="username" autoCapitalize="characters" placeholder="HV0001" />
        </Field>
        <Field label="Mã kích hoạt">
          <input name="code" className={inputCls} inputMode="numeric" autoComplete="one-time-code" maxLength={12} />
        </Field>
        <Field label={`Mật khẩu mới (tối thiểu ${PASSWORD_MIN} ký tự)`}>
          <input name="password" type="password" className={inputCls} autoComplete="new-password" />
        </Field>
        <Field label="Nhập lại mật khẩu">
          <input name="confirm" type="password" className={inputCls} autoComplete="new-password" />
        </Field>
      </ActionForm>
    </MemberAuthFrame>
  );
}
