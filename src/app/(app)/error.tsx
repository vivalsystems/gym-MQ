"use client";

// Trang lỗi dùng chung cho khu vực sau đăng nhập: hiển thị thông báo thay vì trang lỗi mặc định.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-lg rounded-lg border border-red-200 bg-white p-6 text-center shadow-sm">
      <div className="text-3xl">⚠️</div>
      <h1 className="mt-2 text-lg font-semibold">Không thực hiện được thao tác</h1>
      <p className="mt-1 text-sm text-slate-600">
        {/quyền|đăng nhập|chỉ/.test(error.message) ? error.message : "Có lỗi xảy ra. Vui lòng thử lại."}
      </p>
      <button onClick={reset} className="mt-4 rounded-md bg-blue-600 px-4 py-1.5 text-sm text-white hover:bg-blue-700">Thử lại</button>
    </div>
  );
}
