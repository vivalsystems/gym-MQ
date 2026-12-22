"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Qr = { token: string; ttl: number; svg: string };

/**
 * Thẻ QR của hội viên (BR-31). Tự lấy mã mới khi còn 10% thời hạn, và khi mở lại màn hình điện thoại
 * (trình duyệt tạm dừng hẹn giờ lúc tắt màn hình nên mã đang hiện có thể đã hết hạn).
 */
export function MemberQr() {
  const [qr, setQr] = useState<Qr | null>(null);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState("");
  const router = useRouter();
  const until = useRef(0);
  const ttl = useRef(0);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const r = await fetch("/hoi-vien/the-qr", { cache: "no-store" });
      if (r.status === 401 || r.redirected) {
        router.push("/hoi-vien/dang-nhap");
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const next: Qr = await r.json();
      ttl.current = next.ttl;
      until.current = Date.now() + next.ttl * 1000;
      setQr(next);
      setLeft(next.ttl);
      setError("");
    } catch {
      setError("Mất kết nối, đang thử lại. Anh/chị có thể đọc mã hội viên cho lễ tân.");
    } finally {
      loading.current = false;
    }
  }, [router]);

  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      const s = Math.max(0, Math.ceil((until.current - Date.now()) / 1000));
      setLeft(s);
      if (s <= Math.max(3, ttl.current * 0.1)) void load();
    };
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  const live = qr && left > 0;
  return (
    <div className="flex flex-col items-center" data-testid="member-qr" data-token={live ? qr.token : undefined}>
      <div className="aspect-square w-full max-w-64 [&_svg]:h-full [&_svg]:w-full">
        {live ? (
          <div role="img" aria-label="Mã QR check-in" className="h-full" dangerouslySetInnerHTML={{ __html: qr.svg }} />
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-500">Đang tạo mã...</div>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500 tabular-nums" aria-live="off">{live ? `Mã tự đổi, còn hiệu lực ${left} giây` : " "}</p>
      {error && <p className="mt-2 text-center text-sm text-red-600">{error}</p>}
    </div>
  );
}
