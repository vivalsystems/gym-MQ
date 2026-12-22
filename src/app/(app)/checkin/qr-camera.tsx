"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Icon } from "@/components/icons";

/** Cạnh dài của khung hình đưa vào bộ giải mã và khoảng cách hai lần đọc: đủ nét cho mã 40 chữ số, nhẹ cho máy quầy. */
const MAX_SIDE = 640;
const SCAN_MS = 200;

/**
 * Quét QR bằng camera máy tính/máy tính bảng ở quầy (BR-31). Quầy có máy quét USB thì không cần phần này:
 * máy quét gõ mã vào ô nhập như bàn phím. Trình duyệt chỉ cho dùng camera trên HTTPS hoặc localhost.
 */
export function QrCamera({ onToken }: { onToken: (token: string) => void }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const handler = useRef(onToken);
  useEffect(() => {
    handler.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    let last = "";
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function scan() {
      const v = video.current;
      if (!v || !ctx || !v.videoWidth) return;
      const k = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * k);
      canvas.height = Math.round(v.videoHeight * k);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const token = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? "";
      // Mã nằm trước camera nhiều khung hình liên tiếp: chỉ gửi một lần
      if (token && token !== last) {
        last = token;
        handler.current(token);
      }
    }

    async function start() {
      try {
        if (!navigator.mediaDevices) throw new Error("insecure");
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play();
        }
        timer = setInterval(scan, SCAN_MS);
      } catch (e) {
        if (stopped) return;
        setError(
          e instanceof Error && e.message === "insecure"
            ? "Trình duyệt chỉ cho dùng camera khi vào bằng HTTPS hoặc localhost. Dùng máy quét USB hoặc nhập mã hội viên."
            : "Không mở được camera. Kiểm tra quyền camera của trình duyệt.",
        );
        setOn(false);
      }
    }
    void start();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on]);

  return (
    <div className="mt-3">
      <button type="button" onClick={() => { setError(""); setOn((v) => !v); }}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
        <Icon name="camera" className="h-4 w-4" />
        {on ? "Tắt camera" : "Quét QR bằng camera"}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {on && <video ref={video} muted playsInline className="mt-3 aspect-video w-full max-w-md rounded-lg bg-slate-900 object-cover" />}
    </div>
  );
}
