import { TZ } from "./dates";

const moneyFmt = new Intl.NumberFormat("vi-VN");

/** 1500000 -> "1.500.000 đ" */
export function money(n: number | null | undefined) {
  return `${moneyFmt.format(Math.round(n ?? 0))} đ`;
}

export function num(n: number | null | undefined) {
  return moneyFmt.format(n ?? 0);
}

/** dd/mm/yyyy */
export function fmtDate(d: Date | null | undefined) {
  if (!d) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/** dd/mm/yyyy hh:mm */
export function fmtDateTime(d: Date | null | undefined) {
  if (!d) return "";
  return `${fmtDate(d)} ${fmtTime(d)}`;
}

export function fmtTime(d: Date | null | undefined) {
  if (!d) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** "2026-12" -> "12/2026" */
export function fmtPeriod(p: string) {
  const [y, m] = p.split("-");
  return `${m}/${y}`;
}

export function pct(rate: number) {
  return `${Math.round(rate * 1000) / 10}%`;
}
