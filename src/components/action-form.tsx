"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import Link from "next/link";
import type { ActionState } from "@/lib/action";
import { CopyButton } from "./copy-button";

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  submitLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  variant?: "primary" | "danger" | "secondary";
  confirm?: string;
  inline?: boolean;
  /** Nút gửi chiếm hết chiều ngang (dùng cho form hẹp như đăng nhập). */
  block?: boolean;
  /** Thành công thì thay cả form bằng thông báo (kết quả chỉ hiện một lần, không gửi lại được). */
  doneView?: boolean;
  /** Dùng với doneView: việc đã xong từ trước, không hiện form. Giữ component để thông báo vừa trả về không mất khi trang tải lại. */
  closed?: boolean;
};

const BTN = {
  primary: "bg-brand-600 hover:bg-brand-700 text-white shadow-sm",
  danger: "bg-red-600 hover:bg-red-700 text-white shadow-sm",
  secondary: "bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-sm",
};

/** Form gọi Server Action, hiển thị lỗi/thành công trả về (React useActionState). */
export function ActionForm({
  action,
  children,
  submitLabel = "Lưu",
  className = "",
  resetOnSuccess = false,
  variant = "primary",
  confirm,
  inline = false,
  block = false,
  doneView = false,
  closed = false,
}: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  if (doneView && state.ok) {
    return <div role="status" className="rounded-lg bg-emerald-50 p-4 text-sm leading-relaxed whitespace-pre-line text-emerald-800">{state.ok}<FollowUp state={state} /></div>;
  }
  if (closed) return null;
  return (
    <form
      ref={ref}
      action={formAction}
      className={inline ? `inline-flex items-center gap-2 ${className}` : `space-y-3 ${className}`}
      onSubmit={(e) => {
        // Tự gọi action thay vì để React submit mặc định: React 19 tự reset form sau mỗi lần submit,
        // làm mất dữ liệu người dùng đã nhập khi có lỗi kiểm tra. Ở đây chỉ reset khi thành công.
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      <div className={inline ? "inline-flex items-center gap-2" : block ? "flex flex-col items-stretch gap-2 pt-1" : "flex flex-wrap items-center gap-3"}>
        <button
          type="submit"
          disabled={pending}
          className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${BTN[variant]}`}
        >
          {pending ? "Đang xử lý..." : submitLabel}
        </button>
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
      <FollowUp state={state} />
    </form>
  );
}

/** Việc nên làm ngay sau khi thao tác thành công. */
function FollowUp({ state }: { state: ActionState }) {
  if (!state.ok || (!state.next && !state.copy)) return null;
  return (
    <div data-testid="buoc-tiep" className="mt-2 rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-slate-700">
      <div className="font-semibold text-brand-700">Bước tiếp theo</div>
      {state.copy && <><p className="my-2">Gửi khách tin nhắn này:</p><p className="mb-2 rounded-md bg-white p-2.5 break-words whitespace-pre-line select-all">{state.copy}</p><CopyButton text={state.copy} /></>}
      {state.next && (
        <Link href={state.next.href} target={state.next.newTab ? "_blank" : undefined} className="mt-2 inline-flex rounded-lg bg-brand-600 px-3.5 py-2 font-medium text-white hover:bg-brand-700">{state.next.label}</Link>
      )}
    </div>
  );
}
