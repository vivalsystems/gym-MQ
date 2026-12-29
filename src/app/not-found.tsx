import type { Metadata } from "next";
import { LinkButton } from "@/components/ui";

export const metadata: Metadata = { title: "Không tìm thấy trang" };

/** Địa chỉ gõ sai hoặc trang không còn. Chưa biết người xem là ai nên chỉ cả hai lối về. */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200/80 bg-surface p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold">Không tìm thấy trang</h1>
        <p className="mt-1 mb-4 text-sm text-slate-600">Địa chỉ không đúng hoặc trang không còn.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <LinkButton href="/hoi-vien">Cổng hội viên</LinkButton>
          <LinkButton href="/dashboard" variant="secondary">Khu nhân viên</LinkButton>
        </div>
      </div>
    </main>
  );
}
