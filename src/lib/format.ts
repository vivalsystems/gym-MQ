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

const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

/** Đọc nhóm 3 chữ số. `full` = nhóm không đứng đầu (cần đọc "không trăm", "lẻ"). */
function readTriple(n: number, full: boolean) {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
  const out: string[] = [];
  if (h > 0 || full) out.push(`${DIGITS[h]} trăm`);
  if (t > 1) {
    out.push(`${DIGITS[t]} mươi`);
    if (u === 1) out.push("mốt");
    else if (u === 4) out.push("tư");
    else if (u === 5) out.push("lăm");
    else if (u > 0) out.push(DIGITS[u]);
  } else if (t === 1) {
    out.push("mười");
    if (u === 5) out.push("lăm");
    else if (u > 0) out.push(DIGITS[u]);
  } else if (u > 0) {
    if (h > 0 || full) out.push("lẻ");
    out.push(DIGITS[u]);
  }
  return out.join(" ");
}

/** Đọc số tiền bằng chữ: 1250000 -> "Một triệu hai trăm năm mươi nghìn đồng". */
export function moneyInWords(amount: number) {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return "Không đồng";
  const units = ["", "nghìn", "triệu", "tỷ"];
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    // Nhóm từ "tỷ" trở lên lặp lại đơn vị: 1.000.000.000.000 = "nghìn tỷ"
    const unit = i >= 3 ? [units[i - 3], "tỷ"].filter(Boolean).join(" ") : units[i];
    parts.push([readTriple(g, i < groups.length - 1), unit].filter(Boolean).join(" "));
  }
  const s = parts.join(" ") + " đồng";
  return (amount < 0 ? "Âm " : "") + s.charAt(0).toUpperCase() + s.slice(1);
}
