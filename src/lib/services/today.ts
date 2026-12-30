import { db } from "../db";
import { CONTACT_KIND_LABEL, POSITION_LABEL, type Role } from "../constants";
import { addDays, addMonthsPeriod, diffDays, periodOf, startOfDay, toDateInput } from "../dates";
import { fmtDate, fmtPeriod, fmtTime, money } from "../format";
import { renewalKind } from "../package-access";
import { getNumber } from "../settings";
import { waitedText, waitingContactCount, waitingContacts } from "./contact";
import { agreedProspects, dueProspects } from "./prospect";
import { pendingRequestCount } from "./pt-request";
import { pendingRegistrationCount } from "./registration";
import { debtList } from "./report";

/**
 * Màn hình "Việc hôm nay": mỗi vai thấy những việc đang chờ chính mình xử lý, việc gấp trước.
 * Chỉ đọc và suy ra từ dữ liệu sẵn có, không lưu danh sách việc riêng nên không bao giờ lệch với thực tế:
 * xử lý xong ở trang nghiệp vụ thì việc tự biến mất ở đây.
 */
export type TaskItem = { key: string; label: string; sub: string; href?: string };
export type TodayTask = {
  key: string;
  title: string;
  count: number;
  /** Vì sao cần làm hoặc làm thế nào, một câu. */
  hint: string;
  /** Nút xử lý; không có khi việc xử lý ngay trên từng dòng. */
  action?: { label: string; href: string };
  items: TaskItem[];
};
export type Viewer = { role: Role; employeeId: number | null };

/** Số dòng tối đa của một việc; danh sách đầy đủ nằm ở trang của việc đó. */
export const MAX_ITEMS = 30;

const registrations = async (): Promise<TodayTask> => ({
  key: "dang-ky", title: "Đăng ký hội viên trực tuyến chờ duyệt", count: await pendingRegistrationCount(),
  hint: "Gọi xác nhận với khách rồi duyệt.", action: { label: "Mở danh sách", href: "/duyet-dang-ky" }, items: [],
});

const ptRequests = async (): Promise<TodayTask> => ({
  key: "yeu-cau", title: "Yêu cầu lịch tập chờ trả lời", count: await pendingRequestCount(),
  hint: "Hội viên đang chờ phòng gym đồng ý hoặc đề nghị giờ khác.", action: { label: "Trả lời", href: "/yeu-cau-lich" }, items: [],
});

/** BR-39, tin chờ lâu nhất trước. Quản lý cũng thấy để biết tin nào chưa ai trả lời. */
async function contacts(now: Date): Promise<TodayTask> {
  const [count, rows] = await Promise.all([waitingContactCount(), waitingContacts(MAX_ITEMS)]);
  return {
    key: "tin-hoi-vien", title: "Tin hội viên chưa trả lời", count,
    hint: "Tin chờ lâu nhất xếp trước.", action: { label: "Trả lời", href: "/tin-hoi-vien" },
    items: rows.map((r) => ({ key: String(r.id), label: r.member.fullName, sub: `${CONTACT_KIND_LABEL[r.kind]} · chờ ${waitedText(r.waitingSince!, now)}`, href: `/tin-hoi-vien#tin-${r.id}` })),
  };
}

/** BR-41: khách mình phụ trách đã tới ngày hẹn gọi, trễ hẹn lâu nhất trước. */
async function prospectCalls(now: Date, ownerId: number): Promise<TodayTask> {
  const t = startOfDay(now);
  const rows = await dueProspects(ownerId, now);
  return {
    key: "goi-khach", title: "Khách tiềm năng cần gọi hôm nay", count: rows.length,
    hint: "Gọi xong ghi kết quả ngay để không quên.", action: { label: "Mở danh sách", href: "/khach-tiem-nang" },
    items: rows.slice(0, MAX_ITEMS).map((p) => {
      const late = diffDays(p.nextCallAt!, t);
      return { key: String(p.id), label: p.fullName ?? "", sub: `${p.phone} · ${p.package?.name ?? "chưa rõ gói"} · ${late > 0 ? `trễ hẹn ${late} ngày` : "hẹn hôm nay"}`, href: `/khach-tiem-nang/${p.id}` };
    }),
  };
}

/** BR-41: khách đã đồng ý với nhân viên tư vấn, lễ tân lập gói và thu tiền. */
async function prospectsToSell(): Promise<TodayTask> {
  const rows = await agreedProspects();
  return {
    key: "lap-goi", title: "Khách đồng ý mua, chờ lập gói", count: rows.length, hint: "Bấm tên để lập gói, thông tin khách đã điền sẵn.",
    items: rows.slice(0, MAX_ITEMS).map((p) => ({ key: String(p.id), label: p.fullName ?? "", sub: `${p.phone} · ${p.package?.name ?? "chưa rõ gói"} · tư vấn: ${p.owner.fullName}`, href: `/subscriptions/new?prospectId=${p.id}` })),
  };
}

/** BR-06. Hội viên đã có gói cùng loại nối tiếp thì không cần gọi nữa. `sellerId`: chỉ khách do người này bán (BR-21). */
async function renewals(now: Date, sellerId?: number): Promise<TodayTask> {
  const t = startOfDay(now);
  const warnDays = await getNumber("EXPIRY_WARNING_DAYS", now);
  const [expiring, later] = await Promise.all([
    db.subscription.findMany({
      where: { status: "ACTIVE", endDate: { gte: t, lte: addDays(t, warnDays) }, saleEmployeeId: sellerId },
      select: { id: true, memberId: true, packageType: true, gymAccess: true, classAccess: true, packageName: true, endDate: true, member: { select: { fullName: true, phone: true } } },
      orderBy: { endDate: "asc" },
    }),
    db.subscription.findMany({ where: { status: { in: ["ACTIVE", "FROZEN"] }, endDate: { gt: t } }, select: { memberId: true, packageType: true, gymAccess: true, classAccess: true, endDate: true } }),
  ]);
  const lastEnd = new Map<string, number>();
  for (const s of later) {
    const k = `${s.memberId}|${renewalKind(s)}`;
    lastEnd.set(k, Math.max(lastEnd.get(k) ?? 0, s.endDate.getTime()));
  }
  const todo = expiring.filter((s) => (lastEnd.get(`${s.memberId}|${renewalKind(s)}`) ?? 0) <= s.endDate.getTime());
  return {
    key: "gia-han", title: `Gói hết hạn trong ${warnDays} ngày tới, cần gọi gia hạn`, count: todo.length,
    hint: sellerId === undefined ? "Bấm tên để đăng ký gói tiếp theo." : "Gọi nhắc gia hạn, khách đồng ý thì báo lễ tân đăng ký gói.",
    items: todo.slice(0, MAX_ITEMS).map((s) => ({
      key: String(s.id), label: s.member.fullName, sub: `${s.member.phone} · ${s.packageName} · ${left(diffDays(t, s.endDate))}`,
      href: sellerId === undefined ? `/subscriptions/new?memberId=${s.memberId}` : `/subscriptions/${s.id}`,
    })),
  };
}
const left = (days: number) => (days === 0 ? "hết hạn hôm nay" : `còn ${days} ngày`);

/** BR-04, nợ lâu nhất trước. */
async function debts(now: Date, sellerId?: number): Promise<TodayTask> {
  const list = (await debtList(sellerId === undefined ? {} : { saleEmployeeId: sellerId })).reverse();
  return {
    key: "cong-no", title: `Đăng ký còn nợ, tổng ${money(list.reduce((x, d) => x + d.debt, 0))}`, count: list.length,
    hint: "Nợ lâu nhất xếp trước.", action: sellerId === undefined ? { label: "Xem công nợ", href: "/debts" } : undefined,
    items: list.slice(0, MAX_ITEMS).map((d) => ({
      key: String(d.id), label: d.member.fullName, href: `/subscriptions/${d.id}`,
      sub: `${d.member.phone} · còn nợ ${money(d.debt)} · từ ${fmtDate(d.startDate)} (${Math.max(0, diffDays(d.startDate, now))} ngày)`,
    })),
  };
}

/** Buổi PT đã tập xong mà chưa ghi kết quả: chưa trừ buổi, chưa sinh hoa hồng (BR-11, BR-35). */
async function unconfirmedPt(now: Date, trainerId?: number): Promise<TodayTask> {
  const rows = (
    await db.ptSession.findMany({
      where: { status: "SCHEDULED", startAt: { lt: now }, trainerId },
      select: { id: true, startAt: true, durationMin: true, member: { select: { fullName: true } }, trainer: { select: { fullName: true } } },
      orderBy: { startAt: "asc" },
    })
  ).filter((p) => p.startAt.getTime() + p.durationMin * 60_000 <= now.getTime());
  const link = (d: Date) => `/pt?from=${toDateInput(d)}`;
  return {
    key: "xac-nhan-pt", title: "Buổi PT đã qua, chưa xác nhận", count: rows.length,
    hint: "Ghi Hoàn thành hoặc Vắng để trừ buổi và tính hoa hồng.",
    action: rows.length ? { label: "Xác nhận", href: link(rows[0].startAt) } : undefined,
    items: rows.slice(0, MAX_ITEMS).map((p) => ({
      key: String(p.id), label: p.member.fullName, sub: `${fmtDate(p.startAt)} ${fmtTime(p.startAt)}${trainerId === undefined ? ` · HLV ${p.trainer.fullName}` : ""}`, href: link(p.startAt),
    })),
  };
}

async function unfinishedClasses(now: Date, trainerId?: number): Promise<TodayTask> {
  const rows = await db.classSession.findMany({
    where: { status: "SCHEDULED", endAt: { lte: now }, trainerId },
    select: { id: true, startAt: true, classType: { select: { name: true } }, trainer: { select: { fullName: true } } },
    orderBy: { startAt: "asc" },
  });
  return {
    key: "diem-danh", title: "Lớp đã dạy, chưa điểm danh xong", count: rows.length, hint: "Điểm danh rồi bấm Kết thúc lớp.",
    items: rows.slice(0, MAX_ITEMS).map((c) => ({
      key: String(c.id), label: c.classType.name, sub: `${fmtDate(c.startAt)} ${fmtTime(c.startAt)}${trainerId === undefined ? ` · HLV ${c.trainer.fullName}` : ""}`, href: `/classes/${c.id}`,
    })),
  };
}

async function attendance(now: Date): Promise<TodayTask> {
  const t = startOfDay(now);
  const [staff, marked] = await Promise.all([
    db.employee.findMany({ where: { status: "ACTIVE", startDate: { lt: addDays(t, 1) } }, select: { id: true, fullName: true, position: true }, orderBy: { code: "asc" } }),
    db.attendance.findMany({ where: { workDate: { gte: t, lt: addDays(t, 1) } }, select: { employeeId: true } }),
  ]);
  const done = new Set(marked.map((a) => a.employeeId));
  const rows = staff.filter((e) => !done.has(e.id));
  return {
    key: "cham-cong", title: "Nhân viên chưa chấm công hôm nay", count: rows.length, hint: "Người nghỉ cũng cần ghi Vắng hoặc Nghỉ phép.",
    action: { label: "Chấm công", href: "/attendance" },
    items: rows.slice(0, MAX_ITEMS).map((e) => ({ key: String(e.id), label: e.fullName, sub: POSITION_LABEL[e.position] ?? "" })),
  };
}

/** Kỳ lương tháng trước: kế toán lập, quản lý duyệt (BR-16). */
async function payrollToMake(now: Date): Promise<TodayTask> {
  const period = addMonthsPeriod(periodOf(now), -1);
  const exists = await db.payroll.findUnique({ where: { period }, select: { id: true } });
  return {
    key: "lap-luong", title: `Bảng lương ${fmtPeriod(period)} chưa lập`, count: exists ? 0 : 1, hint: "Chấm công đủ rồi tính lương, sau đó quản lý duyệt.",
    action: { label: "Lập bảng lương", href: "/payroll" }, items: [],
  };
}

/** Bảng nháp của kỳ đã kết thúc. Kỳ đang chạy chưa đủ số liệu nên chưa nhắc. */
async function payrollToApprove(now: Date): Promise<TodayTask> {
  const rows = await db.payroll.findMany({ where: { status: "DRAFT", period: { lt: periodOf(now) } }, select: { period: true }, orderBy: { period: "asc" } });
  return {
    key: "duyet-luong", title: "Bảng lương chờ duyệt", count: rows.length, hint: "Xem lại rồi duyệt. Duyệt xong bảng lương bị khóa.",
    items: rows.map((p) => ({ key: p.period, label: `Kỳ ${fmtPeriod(p.period)}`, sub: "Bản nháp", href: `/payroll/${p.period}` })),
  };
}

export async function todayTasks(v: Viewer, now = new Date()): Promise<TodayTask[]> {
  const me = v.employeeId ?? -1;
  switch (v.role) {
    case "RECEPTIONIST":
      return Promise.all([registrations(), ptRequests(), contacts(now), prospectsToSell(), prospectCalls(now, me), renewals(now), unconfirmedPt(now), debts(now)]);
    case "TRAINER":
      return Promise.all([unconfirmedPt(now, me), unfinishedClasses(now, me)]);
    case "SALES":
      return Promise.all([prospectCalls(now, me), renewals(now, me), debts(now, me)]);
    case "ACCOUNTANT":
      return Promise.all([attendance(now), payrollToMake(now), debts(now)]);
    case "ADMIN":
      return Promise.all([payrollToApprove(now), registrations(), ptRequests(), contacts(now), prospectsToSell(), prospectCalls(now, me), unconfirmedPt(now), unfinishedClasses(now), renewals(now), debts(now)]);
  }
}

/** Lớp và buổi PT của một khoảng ngày, còn hiệu lực, theo giờ. `trainerId`: chỉ của HLV đó (BR-25). */
export async function agenda(from: Date, days: number, trainerId?: number) {
  const where = { trainerId, status: "SCHEDULED", startAt: { gte: from, lt: addDays(from, days) } };
  const [pts, classes] = await Promise.all([
    db.ptSession.findMany({ where, select: { id: true, startAt: true, subscriptionId: true, member: { select: { fullName: true } }, trainer: { select: { fullName: true } } } }),
    db.classSession.findMany({
      where, select: { id: true, startAt: true, room: true, capacity: true, classType: { select: { name: true } }, trainer: { select: { fullName: true } }, _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } } },
    }),
  ]);
  return [
    ...pts.map((p) => ({ key: `pt-${p.id}`, at: p.startAt, label: `PT: ${p.member.fullName}`, trainer: p.trainer.fullName, sub: "", href: `/subscriptions/${p.subscriptionId}` })),
    ...classes.map((c) => ({ key: `lop-${c.id}`, at: c.startAt, label: `Lớp ${c.classType.name}`, trainer: c.trainer.fullName, sub: `${c.room}, ${c._count.bookings}/${c.capacity} chỗ`, href: `/classes/${c.id}` })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}
