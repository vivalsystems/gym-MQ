import { noAccent } from "./no-accent";

/** Tìm hội viên theo tên (không cần dấu), số điện thoại (có thể gõ cách) hoặc mã. Dùng chung cho các ô tìm trên form. */
export function searchMembers<M extends { code: string; fullName: string; phone: string }>(members: M[], text: string): M[] {
  const words = noAccent(text).split(/\s+/).filter(Boolean);
  const digits = text.replace(/\D/g, "");
  return members.filter((m) => words.every((w) => noAccent(`${m.fullName} ${m.phone} ${m.code}`).includes(w)) || (/^[\d\s.]+$/.test(text) && digits !== "" && m.phone.includes(digits)));
}
