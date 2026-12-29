import { LinkButton } from "./ui";

/** Chỉ bước tiếp theo của quy trình, để người dùng không phải tự nhớ. Nội dung suy ra từ dữ liệu của trang. */
export function NextStep({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <div data-testid="buoc-tiep" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
      <p className="text-sm text-slate-700"><span className="font-semibold text-brand-700">Bước tiếp theo: </span>{text}</p>
      <LinkButton href={href}>{label}</LinkButton>
    </div>
  );
}
