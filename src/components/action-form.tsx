"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { unstable_isUnrecognizedActionError as isUnknownAction } from "next/navigation";
import type { ActionState } from "@/lib/action";
import { restoreDraft, saveDraft } from "@/lib/form-draft";
import { CopyButton } from "./copy-button";
import { showToast } from "./toast";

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
  /** Tên riêng của form: khi phải tải lại vì trang là bản cũ thì giữ nội dung đã điền (trừ mật khẩu, ô đồng ý). */
  draftKey?: string;
  /** Tắt kiểm tra của trình duyệt (chỉ báo từng ô một); máy chủ phải trả về đủ các lỗi cùng lúc. */
  noValidate?: boolean;
  /** Báo thành công ở góc màn hình: dùng khi làm xong thì form biến mất theo dòng vừa xử lý, câu báo cạnh nút không kịp thấy. */
  toast?: boolean;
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
  draftKey,
  noValidate,
  toast = false,
}: Props) {
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      const res = await action(prev, fd);
      if (toast && res?.ok) showToast(res.ok);
      return res;
    } catch (e) {
      // Bản mới không còn thao tác này. Lỗi khác (kể cả lệnh chuyển trang của Next) để Next xử lý
      if (isUnknownAction(e)) return { stale: true };
      throw e;
    }
  }, {});
  const ref = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLSpanElement>(null);
  const [restored, setRestored] = useState(false);
  const stale = state.stale || (!!state.error && !!state.build && state.build !== process.env.APP_BUILD);
  useEffect(() => {
    if (draftKey && ref.current) restoreDraft(draftKey, ref.current).then((had) => had && setRestored(true));
  }, [draftKey]);
  // Form dài trên điện thoại: lỗi hiện dưới nút gửi, cuộn tới cho khách thấy
  useEffect(() => {
    if (state.error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [state]);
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
      noValidate={noValidate}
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
      {restored && <p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Đã tải bản mới và giữ lại nội dung vừa điền. Vui lòng kiểm tra lại, điền các ô còn trống rồi gửi.</p>}
      {children}
      <div className={inline ? "inline-flex items-center gap-2" : block ? "flex flex-col items-stretch gap-2 pt-1" : "flex flex-wrap items-center gap-3"}>
        <button
          type="submit"
          disabled={pending}
          className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${BTN[variant]}`}
        >
          {pending ? "Đang xử lý..." : submitLabel}
        </button>
        {state.error && !state.stale && <span ref={errorRef} className="scroll-mb-4 text-sm whitespace-pre-line text-red-600">{state.error}</span>}
        {state.ok && !toast && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
      {stale && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>Phần mềm vừa được nâng cấp nên trang đang mở là bản cũ. Tải lại trang rồi gửi lại{draftKey ? "; nội dung đã điền được giữ, trừ mật khẩu và ô đồng ý" : ""}.</p>
          <button
            type="button"
            className="mt-2 rounded-lg bg-brand-600 px-3.5 py-2 font-medium text-white hover:bg-brand-700"
            onClick={() => {
              if (draftKey && ref.current) saveDraft(draftKey, ref.current);
              window.location.reload();
            }}
          >
            Tải lại trang
          </button>
        </div>
      )}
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
        <Link href={state.next.href} target={state.next.newTab ? "_blank" : undefined} className={`mt-2 inline-flex rounded-lg bg-brand-600 px-3.5 py-2 font-medium text-white hover:bg-brand-700 ${state.copy ? "ml-2" : ""}`}>{state.next.label}</Link>
      )}
    </div>
  );
}
