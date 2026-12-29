import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { Field, inputCls } from "@/components/ui";
import { connection } from "next/server";
import { getSetting } from "@/lib/settings";
import { loginAction } from "./actions";

const FEATURES = [
  { icon: "users", text: "Hội viên, gói tập, check-in" },
  { icon: "calendar-days", text: "Lịch lớp và lịch PT" },
  { icon: "banknote", text: "Thu tiền, công nợ, báo cáo doanh thu" },
  { icon: "calculator", text: "Chấm công, hoa hồng, bảng lương" },
];

export const metadata: Metadata = { title: "Đăng nhập nhân viên" };

export default async function LoginPage() {
  await connection(); // tên phòng gym đọc từ bảng tham số lúc chạy, không đóng băng lúc build
  const gymName = await getSetting("GYM_NAME").catch(() => "GymApp");
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      {/* Bảng giới thiệu (chỉ màn lớn) */}
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600">
            <Icon name="dumbbell" className="h-6 w-6" />
          </div>
          <div>
            <div className="text-lg font-semibold">{gymName}</div>
            <div className="text-sm text-slate-400">GymApp</div>
          </div>
        </div>
        <div className="relative">
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">Quản lý phòng gym trên một hệ thống duy nhất</h2>
          <ul className="mt-8 space-y-4">
            {FEATURES.map((f) => (
              <li key={f.text} className="flex items-center gap-3 text-slate-300">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white">
                  <Icon name={f.icon} className="h-[18px] w-[18px]" />
                </span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative text-xs text-slate-500">Đồ án tốt nghiệp: Quản lý phòng Gym bằng webapp</div>
      </section>

      {/* Form đăng nhập */}
      <section className="flex items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Icon name="dumbbell" className="h-5 w-5" />
            </div>
            <div className="text-lg font-semibold">{gymName}</div>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Đăng nhập</h1>
          <p className="mt-1 mb-6 text-sm text-slate-500">Khu nhân viên {gymName}</p>
          <div className="rounded-xl border border-slate-200/80 bg-surface p-6 shadow-sm">
            <ActionForm action={loginAction} submitLabel="Đăng nhập" block>
              <Field label="Tên đăng nhập">
                <input name="username" className={inputCls} autoFocus autoComplete="username" />
              </Field>
              <Field label="Mật khẩu">
                <input name="password" type="password" className={inputCls} autoComplete="current-password" />
              </Field>
            </ActionForm>
          </div>
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-600">
            <div className="font-medium">Tài khoản demo (mật khẩu 123456)</div>
            <div className="mt-0.5">admin (Quản lý) · letan (Lễ tân) · ketoan (Kế toán) · pt1 (HLV) · sale1 (Kinh doanh)</div>
          </div>
          <Link href="/hoi-vien/dang-nhap" className="mt-4 flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700">
            <Icon name="qr-code" className="h-4 w-4" />
            Hội viên: xem gói, đặt lớp, mã QR check-in
          </Link>
          <Link href="/dang-ky" className="mt-2 flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700">
            <Icon name="id-card" className="h-4 w-4" />
            Khách mới: đăng ký hội viên trực tuyến
          </Link>
          <Link href="/tu-van" className="mt-2 flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700">
            <Icon name="message-circle" className="h-4 w-4" />
            Khách hàng: hỏi đáp gói tập, lịch lớp, tra cứu gói
          </Link>
        </div>
      </section>
    </main>
  );
}
