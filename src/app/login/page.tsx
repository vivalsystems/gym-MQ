import { ActionForm } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { loginAction } from "./actions";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-800 to-blue-900 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-5 text-center">
          <div className="text-3xl">🏋️</div>
          <h1 className="mt-1 text-xl font-semibold">GymApp</h1>
          <p className="text-sm text-slate-500">Hệ thống quản lý phòng gym</p>
        </div>
        <ActionForm action={loginAction} submitLabel="Đăng nhập">
          <Field label="Tên đăng nhập">
            <input name="username" className={inputCls} autoFocus autoComplete="username" />
          </Field>
          <Field label="Mật khẩu">
            <input name="password" type="password" className={inputCls} autoComplete="current-password" />
          </Field>
        </ActionForm>
        <div className="mt-5 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
          <div className="font-medium">Tài khoản demo (mật khẩu 123456)</div>
          <div>admin (Quản lý) · letan (Lễ tân) · ketoan (Kế toán) · pt1 (HLV)</div>
        </div>
      </div>
    </main>
  );
}
