import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Icon } from "@/components/icons";
import { ChatPanel } from "@/components/chat-panel";
import { getSetting } from "@/lib/settings";

export const metadata: Metadata = { title: "Tư vấn khách hàng" };

/** SC22: Chatbot tư vấn khách hàng. Trang công khai, không cần đăng nhập. */
export default async function ConsultPage() {
  await connection(); // đọc tham số lúc chạy
  const [gymName, hours, phone] = await Promise.all([
    getSetting("GYM_NAME").catch(() => "Phòng tập"),
    getSetting("GYM_OPEN_HOURS").catch(() => ""),
    getSetting("GYM_PHONE").catch(() => ""),
  ]);
  return (
    <main className="min-h-screen bg-canvas">
      <header className="bg-sidebar text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600">
            <Icon name="dumbbell" className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{gymName}</div>
            <div className="text-xs text-slate-400">
              {[hours && `Mở cửa ${hours}`, phone && `Hotline ${phone}`].filter(Boolean).join(" · ")}
            </div>
          </div>
          <Link href="/dang-ky" className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700">Đăng ký hội viên</Link>
          <Link href="/hoi-vien/dang-nhap" className="text-xs text-slate-300 hover:text-white">Cổng hội viên</Link>
          <Link href="/login" className="text-xs text-slate-400 hover:text-white">Nhân viên đăng nhập</Link>
        </div>
      </header>
      <section className="mx-auto max-w-3xl p-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Hỏi đáp cùng trợ lý tư vấn</h1>
        <p className="mt-1 mb-4 text-sm text-slate-500">
          Gói tập, bảng giá, lịch lớp, giờ mở cửa, cách đăng ký. Hội viên tra cứu gói của mình bằng mã hội viên và số điện thoại.
        </p>
        <div className="rounded-xl border border-slate-200/80 bg-surface shadow-sm">
          <ChatPanel greeting={`Xin chào! Tôi là trợ lý tư vấn của ${gymName}. Anh/chị cần tìm hiểu gói tập, lịch lớp hay tra cứu gói của mình?`} />
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Mã hội viên và số điện thoại chỉ được tra cứu trên máy chủ của phòng tập, không gửi cho dịch vụ AI bên ngoài.
        </p>
      </section>
    </main>
  );
}
