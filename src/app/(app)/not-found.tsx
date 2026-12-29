import { LinkButton } from "@/components/ui";

/** Không có dữ liệu hoặc ngoài phạm vi được xem (BR-25). Giữ nguyên khung để người dùng không mất phương hướng. */
export default function AppNotFound() {
  return (
    <div className="mx-auto mt-16 max-w-lg rounded-xl border border-slate-200/80 bg-surface p-6 text-center shadow-sm">
      <h1 className="text-lg font-semibold">Không tìm thấy trang</h1>
      <p className="mt-1 mb-4 text-sm text-slate-600">Dữ liệu không tồn tại hoặc tài khoản của bạn không được xem.</p>
      <LinkButton href="/dashboard">Về Việc hôm nay</LinkButton>
    </div>
  );
}
