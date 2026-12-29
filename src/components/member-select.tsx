"use client";

import Link from "next/link";
import { useState } from "react";
import { noAccent } from "@/lib/no-accent";
import { inputCls } from "./ui";

export type MemberOption = { id: number; code: string; fullName: string; phone: string };

/** Ô chọn hội viên, có ô gõ tên, số điện thoại hoặc mã để rút ngắn danh sách (máy tính bảng không gõ tìm được trong ô chọn). */
export function MemberSelect({ members, initial = "" }: { members: MemberOption[]; initial?: string }) {
  const [q, setQ] = useState("");
  const [value, setValue] = useState(() => (members.some((m) => String(m.id) === initial) ? initial : ""));
  const match = (text: string) => {
    const words = noAccent(text).split(/\s+/).filter(Boolean);
    const digits = text.replace(/\D/g, "");
    return members.filter((m) => words.every((w) => noAccent(`${m.fullName} ${m.phone} ${m.code}`).includes(w)) || (/^[\d\s.]+$/.test(text) && digits !== "" && m.phone.includes(digits)));
  };
  const found = match(q);
  // Người đang chọn luôn còn trong danh sách, không bị bỏ chọn ngầm khi gõ tìm người khác
  const shown = members.filter((m) => String(m.id) === value || found.includes(m));
  return (
    <div className="space-y-2">
      <input
        type="search"
        aria-label="Tìm hội viên"
        placeholder="Gõ tên hoặc số điện thoại để tìm"
        value={q}
        className={inputCls}
        onChange={(e) => {
          setQ(e.target.value);
          const hit = match(e.target.value);
          if (e.target.value.trim() && hit.length === 1) setValue(String(hit[0].id));
        }}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      <select name="memberId" aria-label="Hội viên" value={value} onChange={(e) => setValue(e.target.value)} className={inputCls}>
        <option value="">{q.trim() ? `-- Tìm thấy ${found.length} hội viên, bấm để chọn --` : "-- Chọn hội viên --"}</option>
        {shown.map((m) => <option key={m.id} value={m.id}>{m.fullName} - {m.phone} ({m.code})</option>)}
      </select>
      {q.trim() !== "" && found.length === 0 && (
        <p role="status" className="text-sm text-amber-800">Không có hội viên nào khớp. <Link href="/members/new" className="font-medium underline">Thêm hội viên mới</Link></p>
      )}
    </div>
  );
}
