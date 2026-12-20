"use client";

import { Icon } from "@/components/icons";

// Trang lỗi dùng chung cho khu vực sau đăng nhập: hiển thị thông báo thay vì trang lỗi mặc định.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-lg rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <Icon name="alert-triangle" className="h-6 w-6" />
      </div>
      <h1 className="mt-2 text-lg font-semibold">Không thực hiện được thao tác</h1>
      <p className="mt-1 text-sm text-slate-600">
        {/quyền|đăng nhập|chỉ/.test(error.message) ? error.message : "Có lỗi xảy ra. Vui lòng thử lại."}
      </p>
      <button onClick={reset} className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">Thử lại</button>
    </div>
  );
}
