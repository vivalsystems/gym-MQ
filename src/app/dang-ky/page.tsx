import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { Field, inputCls } from "@/components/ui";
import { WeekdayPicker } from "@/components/weekday-picker";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { START_TIMES } from "@/lib/pt-pattern";
import { PASSWORD_MIN } from "@/lib/services/portal-account";
import { REG_NOTE_MAX } from "@/lib/services/registration";
import { getSetting } from "@/lib/settings";
import { registerAction } from "./actions";

export const metadata: Metadata = { title: "Đăng ký hội viên" };

/** SC31: khách đăng ký hội viên trực tuyến (BR-36). Trang công khai. */
export default async function RegisterPage() {
  await connection(); // đọc tham số, bảng giá lúc chạy
  const [gymName, phone, address, packages] = await Promise.all([
    getSetting("GYM_NAME").catch(() => "Phòng tập"),
    getSetting("GYM_PHONE").catch(() => ""),
    getSetting("GYM_ADDRESS").catch(() => ""),
    db.package.findMany({ where: { isActive: true }, orderBy: [{ type: "asc" }, { price: "asc" }] }),
  ]);
  return (
    <main className="min-h-screen bg-canvas">
      <header className="bg-sidebar text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600"><Icon name="dumbbell" className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{gymName}</div>
            {phone && <div className="text-xs text-slate-400">Hotline {phone}</div>}
          </div>
          <Link href="/tu-van" className="text-xs text-slate-300 hover:text-white">Hỏi đáp</Link>
          <Link href="/hoi-vien/dang-nhap" className="text-xs text-slate-300 hover:text-white">Cổng hội viên</Link>
        </div>
      </header>
      <section className="mx-auto max-w-2xl p-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Đăng ký hội viên</h1>
        <p className="mt-1 mb-4 text-sm text-slate-500">Điền thông tin, lễ tân gọi lại xác nhận gói và giờ tập. Trang này không thu tiền.</p>
        <div className="rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
          <ActionForm action={registerAction} submitLabel="Gửi đăng ký" block doneView className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Họ và tên *"><input name="fullName" required maxLength={100} autoComplete="name" className={inputCls} /></Field>
              <Field label="Số điện thoại *"><input name="phone" required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" placeholder="0912345678" className={inputCls} /></Field>
              <Field label={`Mật khẩu cổng hội viên * (tối thiểu ${PASSWORD_MIN} ký tự)`}><input name="password" type="password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" className={inputCls} /></Field>
              <Field label="Nhập lại mật khẩu *"><input name="confirm" type="password" required maxLength={72} autoComplete="new-password" className={inputCls} /></Field>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-slate-700">Gói quan tâm *</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {packages.map((p) => (
                  <label key={p.id} className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-600 has-focus-visible:ring-2 has-focus-visible:ring-brand-500/40">
                    <input type="radio" name="packageId" value={p.id} required className="sr-only" />
                    <span className="flex justify-between gap-2 font-medium text-slate-800"><span>{p.name}</span><span className="tabular-nums">{money(p.price)}</span></span>
                    <span className="text-xs text-slate-500">{p.type === "PT" ? `Tập riêng với HLV, ${p.sessions} buổi trong ${p.durationDays} ngày` : `Tập tự do trong ${p.durationDays} ngày`}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
              <WeekdayPicker />
              <Field label="Giờ muốn tập">
                <select name="startTime" defaultValue="18:00" className={inputCls}>{START_TIMES.map((t) => <option key={t}>{t}</option>)}</select>
              </Field>
            </div>
            <Field label="Ghi chú"><textarea name="note" rows={2} maxLength={REG_NOTE_MAX} placeholder="Ví dụ: muốn tập với HLV nữ" className={inputCls} /></Field>
            {/* Đổi nội dung dưới đây thì đổi CONSENT_VERSION (services/registration.ts) */}
            <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              <input type="checkbox" name="consent" value="1" required className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
              <span>
                Tôi đồng ý để {gymName}{address && ` (${address})`} xử lý họ tên, số điện thoại, gói và giờ tập tôi vừa điền, chỉ để liên hệ xác nhận, lập hồ sơ và tài khoản hội viên. Mật khẩu được lưu dạng mã hóa một chiều.
                <span className="mt-1 block text-xs text-slate-500">
                  Tôi có quyền xem, sửa, rút lại đồng ý hoặc yêu cầu xóa dữ liệu{phone && ` qua hotline ${phone}`}. Nếu không thành hội viên, họ tên, số điện thoại và mật khẩu được xóa khi lễ tân đóng đăng ký.
                </span>
              </span>
            </label>
          </ActionForm>
        </div>
      </section>
    </main>
  );
}
