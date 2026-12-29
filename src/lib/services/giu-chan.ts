import { db } from "../db";
import { addDays, addMonthsPeriod, diffDays, periodOf, periodRange, startOfDay, today } from "../dates";
import { renewalKind } from "../package-access";
import { getNumber } from "../settings";

/**
 * BR-29: báo cáo giữ chân hội viên (docs/adr/ADR-012-bao-cao-giu-chan.md).
 * Phạm vi: gói thời hạn (packageType = MEMBERSHIP), đăng ký chưa hủy. Mọi ngưỡng đọc từ bảng tham số (GYM-TK-06).
 * Số liệu tính lúc xem từ đăng ký, bảo lưu, check-in; không lưu cột "nguy cơ" nên không có dữ liệu lệch phải đồng bộ.
 */
const TERM_SUB = { packageType: "MEMBERSHIP", status: { not: "CANCELLED" } };

// ---------- Tỷ lệ gia hạn ----------

/** RENEWED: có gói nối tiếp; PENDING: chưa có nhưng còn trong thời gian chờ; LOST: hết thời gian chờ vẫn chưa có. */
export type RenewalOutcome = "RENEWED" | "PENDING" | "LOST";
type SubSpan = { id: number; startDate: Date; endDate: Date };

/** Gói nối tiếp: kết thúc muộn hơn và bắt đầu không quá `graceDays` ngày sau ngày hết hạn (gồm cả gia hạn sớm). */
export function renewalOutcome(sub: SubSpan, memberSubs: SubSpan[], graceDays: number, t: Date): RenewalOutcome {
  const deadline = addDays(sub.endDate, graceDays);
  if (memberSubs.some((n) => n.id !== sub.id && n.endDate > sub.endDate && n.startDate <= deadline)) return "RENEWED";
  return deadline >= t ? "PENDING" : "LOST";
}

export type RenewalRow = { due: number; renewed: number; lost: number; pending: number; rate: number | null };
const emptyRow = (): RenewalRow => ({ due: 0, renewed: 0, lost: 0, pending: 0, rate: null });
function tally(row: RenewalRow, o: RenewalOutcome) {
  row.due++;
  if (o === "RENEWED") row.renewed++;
  else if (o === "LOST") row.lost++;
  else row.pending++;
  row.rate = row.renewed / row.due;
}

/**
 * Tỷ lệ gia hạn theo tháng hết hạn, `months` tháng gần nhất. Mỗi hội viên tính một lần trong tháng,
 * theo gói hết hạn muộn nhất của tháng đó. Tháng còn người trong thời gian chờ là số tạm tính (closed = false).
 */
export async function renewalReport(months = 6, t = today()) {
  const current = periodOf(t);
  const first = addMonthsPeriod(current, -(months - 1));
  const { from } = periodRange(first);
  const [subs, graceRows] = await Promise.all([
    db.subscription.findMany({
      where: { ...TERM_SUB, endDate: { gte: from } },
      select: { id: true, memberId: true, startDate: true, endDate: true, packageName: true, packageType: true, gymAccess: true, classAccess: true },
    }),
    // Thời gian chờ áp dụng theo giá trị hiệu lực tại ngày hết hạn: đổi tham số không làm đổi số liệu tháng cũ
    db.setting.findMany({ where: { key: "RENEWAL_GRACE_DAYS" }, orderBy: { effectiveFrom: "desc" } }),
  ]);
  const graceAt = (d: Date) => {
    const row = graceRows.find((r) => r.effectiveFrom <= d);
    if (!row) throw new Error(`Chưa khai báo tham số RENEWAL_GRACE_DAYS hiệu lực tại ${d.toISOString()}`);
    return Number(row.value);
  };

  const byMember = new Map<number, typeof subs>();
  const lastInMonth = new Map<string, (typeof subs)[number]>();
  for (const s of subs) {
    byMember.set(s.memberId, [...(byMember.get(s.memberId) ?? []), s]);
    const period = periodOf(s.endDate);
    if (period > current) continue;
    const key = `${period}|${s.memberId}`;
    const prev = lastInMonth.get(key);
    if (!prev || s.endDate > prev.endDate) lastInMonth.set(key, s);
  }

  const byMonth = new Map(Array.from({ length: months }, (_, i) => [addMonthsPeriod(first, i), emptyRow()]));
  const byPackage = new Map<string, RenewalRow>();
  for (const s of lastInMonth.values()) {
    const o = renewalOutcome(s, byMember.get(s.memberId)!.filter((n) => renewalKind(n) === renewalKind(s)), graceAt(s.endDate), t);
    tally(byMonth.get(periodOf(s.endDate))!, o);
    if (!byPackage.has(s.packageName)) byPackage.set(s.packageName, emptyRow());
    tally(byPackage.get(s.packageName)!, o);
  }
  const monthly = [...byMonth].map(([period, r]) => ({ period, ...r, closed: r.pending === 0 && period < current }));
  return {
    monthly,
    byPackage: [...byPackage].map(([name, r]) => ({ name, ...r })).sort((a, b) => b.due - a.due),
    /** Tháng gần nhất đã đủ kết quả, dùng làm chỉ số đại diện. */
    latestClosed: monthly.findLast((m) => m.closed && m.due > 0) ?? null,
  };
}

// ---------- Nguy cơ nghỉ tập ----------

export type RiskLevel = "HIGH" | "MEDIUM" | "NONE";
export type RiskParams = { absentMedium: number; absentHigh: number; recentDays: number; baselineDays: number; dropRate: number };

/**
 * Phân loại một hội viên. `days` là các ngày được quyền tập (gói còn hạn, không bảo lưu), mới nhất trước;
 * true = có mặt. Đếm trên ngày được quyền tập nên kỳ bảo lưu và khoảng hở giữa hai gói không bị tính là nghỉ tập.
 */
export function classifyRisk(days: boolean[], p: RiskParams) {
  const i = days.indexOf(true);
  const absentDays = i === -1 ? days.length : i;
  const recent = days.slice(0, p.recentDays);
  const baseline = days.slice(p.recentDays);
  const perWeek = (a: boolean[]) => (a.length ? (a.filter(Boolean).length / a.length) * 7 : 0);
  const recentPerWeek = perWeek(recent);
  // Lịch sử ngắn hơn một cửa sổ gần đây thì chưa đủ căn cứ để so tần suất (hội viên mới)
  const baselinePerWeek = baseline.length >= p.recentDays ? perWeek(baseline) : null;
  const dropped = baselinePerWeek !== null && baselinePerWeek > 0 && recentPerWeek <= baselinePerWeek * (1 - p.dropRate);
  const level: RiskLevel = absentDays >= p.absentHigh ? "HIGH" : absentDays >= p.absentMedium || dropped ? "MEDIUM" : "NONE";
  return { level, absentDays, recentPerWeek, baselinePerWeek, dropped };
}

async function riskParams(t: Date): Promise<RiskParams> {
  const [absentMedium, absentHigh, recentDays, baselineDays, dropRate] = await Promise.all([
    getNumber("RISK_ABSENT_DAYS_MEDIUM", t),
    getNumber("RISK_ABSENT_DAYS_HIGH", t),
    getNumber("RISK_RECENT_DAYS", t),
    getNumber("RISK_BASELINE_DAYS", t),
    getNumber("RISK_DROP_RATE", t),
  ]);
  return { absentMedium, absentHigh, recentDays, baselineDays, dropRate };
}

function groupBy<T>(rows: T[], key: (r: T) => number) {
  const m = new Map<number, T[]>();
  for (const r of rows) {
    const a = m.get(key(r));
    if (a) a.push(r);
    else m.set(key(r), [r]);
  }
  return m;
}

/**
 * Danh sách hội viên có nguy cơ nghỉ tập, trong số hội viên đang có quyền tập hôm nay.
 * Có mặt = ngày có check-in, hoặc có buổi PT hoàn thành, hoặc được điểm danh lớp (lễ tân quên check-in không gây báo nhầm).
 */
export async function riskReport(t = today()) {
  const params = await riskParams(t);
  // Đủ dài để thấy cả ngưỡng vắng lẫn hai cửa sổ tần suất
  const span = Math.max(params.recentDays + params.baselineDays, params.absentHigh);
  const from = addDays(t, -(span - 1));
  const to = addDays(t, 1);

  // Sáu truy vấn cố định, ghép trong bộ nhớ (ADR-009). Không dùng select lồng nhau từ hội viên: cách đó truyền từng id
  // hội viên làm tham số, SQLite từ chối khi có hơn khoảng 1.000 hội viên đang tập. Cũng không lọc "hội viên có gói còn hạn"
  // bằng truy vấn con: với 5.000 hội viên câu đó mất vài giây trên SQLite; hội viên hết hạn bị loại ở `entitled(t)` bên dưới (ADR-014).
  const [members, subs, checkIns, ptSessions, bookings, freezes] = await Promise.all([
    db.member.findMany({ where: { status: "ACTIVE" }, select: { id: true, code: true, fullName: true, phone: true } }),
    db.subscription.findMany({
      where: { ...TERM_SUB, startDate: { lte: t }, endDate: { gte: from } },
      select: { id: true, memberId: true, startDate: true, endDate: true, packageName: true },
      orderBy: { endDate: "desc" },
    }),
    db.checkIn.findMany({ where: { checkInAt: { gte: from, lt: to } }, select: { memberId: true, checkInAt: true } }),
    db.ptSession.findMany({ where: { status: "DONE", startAt: { gte: from, lt: to } }, select: { memberId: true, startAt: true } }),
    db.classBooking.findMany({
      where: { status: "ATTENDED", session: { startAt: { gte: from, lt: to } } },
      select: { memberId: true, session: { select: { startAt: true } } },
    }),
    db.subscriptionFreeze.findMany({ where: { status: { not: "CANCELLED" }, toDate: { gte: from } }, select: { subscriptionId: true, fromDate: true, toDate: true } }),
  ]);
  const freezesOf = groupBy(freezes, (f) => f.subscriptionId);
  const subsOf = groupBy(subs.map((s) => ({ ...s, freezes: freezesOf.get(s.id) ?? [] })), (s) => s.memberId);
  const visitsOf = groupBy(
    [
      ...checkIns.map((c) => ({ memberId: c.memberId, at: c.checkInAt })),
      ...ptSessions.map((p) => ({ memberId: p.memberId, at: p.startAt })),
      ...bookings.map((b) => ({ memberId: b.memberId, at: b.session.startAt })),
    ],
    (v) => v.memberId,
  );

  let tracked = 0;
  const rows = [];
  for (const m of members) {
    const own = subsOf.get(m.id) ?? [];
    const entitled = (day: Date) =>
      own.some((s) => s.startDate <= day && s.endDate >= day && !s.freezes.some((f) => f.fromDate <= day && f.toDate >= day));
    if (!entitled(t)) continue; // không có gói còn hạn, hoặc đang bảo lưu
    tracked++;
    const visits = (visitsOf.get(m.id) ?? []).map((v) => v.at);
    const present = new Set(visits.map((d) => startOfDay(d).getTime()));
    const days: boolean[] = [];
    for (let i = 0; i < span; i++) {
      const day = addDays(t, -i);
      if (entitled(day)) days.push(present.has(day.getTime()));
    }
    const risk = classifyRisk(days, params);
    if (risk.level === "NONE") continue;
    const sub = own[0]; // gói hết hạn muộn nhất
    rows.push({
      id: m.id, code: m.code, fullName: m.fullName, phone: m.phone,
      packageName: sub.packageName, endDate: sub.endDate, daysLeft: diffDays(t, sub.endDate),
      lastVisit: visits.length ? new Date(Math.max(...visits.map((d) => d.getTime()))) : null,
      ...risk,
    });
  }
  // Nguy cơ cao trước; cùng mức thì gói sắp hết hạn trước (còn ít thời gian để giữ)
  rows.sort((a, b) => Number(b.level === "HIGH") - Number(a.level === "HIGH") || a.daysLeft - b.daysLeft || b.absentDays - a.absentDays || a.id - b.id);
  return {
    params, span, tracked, rows,
    high: rows.filter((r) => r.level === "HIGH").length,
    medium: rows.filter((r) => r.level === "MEDIUM").length,
  };
}
