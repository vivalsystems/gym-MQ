/**
 * Dữ liệu mẫu cho demo: khoảng 4 tháng hoạt động tính lùi từ ngày chạy seed.
 * Dùng chính các hàm nghiệp vụ (đăng ký, thu tiền, xác nhận PT, chấm công, tính lương)
 * để số liệu hoa hồng, công nợ, bảng lương nhất quán với quy tắc GYM-TK-05.
 * Chạy: npm run db:seed  (hoặc npm run db:reset để làm sạch và nạp lại)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { isPostgres } from "../src/lib/db-kind";
import {
  addDays,
  addMonthsPeriod,
  periodOf,
  today,
  vnDate,
  vnParts,
} from "../src/lib/dates";
import { ALL_CLASSES } from "../src/lib/package-access";
import { createSubscriptionTx, syncSubscriptionStatuses } from "../src/lib/services/subscription";
import { createPayment } from "../src/lib/services/payment";
import { cancelPtSession, completePtSession, createPtSession, markPtNoShow } from "../src/lib/services/schedule";
import { createProspect, recordCall } from "../src/lib/services/prospect";
import type { CallResult } from "../src/lib/constants";
import { submitRegistration } from "../src/lib/services/registration";
import { createContact, staffReply } from "../src/lib/services/contact";
import { submitRequest } from "../src/lib/services/pt-request";
import { saveAttendance } from "../src/lib/services/attendance";
import { approvePayroll, computePayroll } from "../src/lib/services/payroll";

// PRNG cố định để mỗi lần seed ra cùng một bộ dữ liệu
let seed = 20261220;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
const chance = (p: number) => rand() < p;
const at = (day: Date, hour: number, minute = 0) => {
  const p = vnParts(day);
  return vnDate(p.year, p.month, p.day, hour, minute);
};
/** Không để phát sinh nghiệp vụ ở tương lai */
const notFuture = (d: Date) => (d > new Date() ? new Date(Date.now() - 30 * 60_000) : d);

const DAYS_BACK = 120;
const T = today();
const START = addDays(T, -DAYS_BACK);

async function clear() {
  // Xóa theo thứ tự phụ thuộc khóa ngoại
  await db.payrollItem.deleteMany();
  await db.payroll.deleteMany();
  await db.commission.deleteMany();
  await db.feedback.deleteMany();
  await db.ptScheduleTurn.deleteMany();
  await db.ptScheduleRequest.deleteMany();
  await db.ptSession.deleteMany();
  await db.classBooking.deleteMany();
  await db.classSession.deleteMany();
  await db.classType.deleteMany();
  await db.checkIn.deleteMany();
  await db.payment.deleteMany();
  await db.subscriptionFreeze.deleteMany();
  await db.prospectCall.deleteMany();
  await db.prospect.deleteMany();
  await db.subscription.deleteMany();
  await db.onlineRegistration.deleteMany();
  await db.auditLog.deleteMany();
  await db.package.deleteMany();
  await db.contactMessage.deleteMany();
  await db.contactThread.deleteMany();
  await db.memberAccount.deleteMany();
  await db.member.deleteMany();
  await db.attendance.deleteMany();
  await db.user.deleteMany();
  await db.employee.deleteMany();
  await db.setting.deleteMany();
  // Đặt lại bộ đếm id tự tăng để mỗi lần seed id bắt đầu từ 1 (đường dẫn demo ổn định)
  if (isPostgres) {
    const seqs = await db.$queryRawUnsafe<{ seq: string }[]>(
      `SELECT pg_get_serial_sequence(format('%I.%I', table_schema, table_name), column_name) AS seq
       FROM information_schema.columns
       WHERE table_schema = current_schema() AND column_default LIKE 'nextval(%'`,
    );
    for (const { seq } of seqs) if (seq) await db.$executeRawUnsafe(`SELECT setval('${seq}', 1, false)`);
  } else {
    await db.$executeRawUnsafe("DELETE FROM sqlite_sequence");
  }
}

async function seedSettings() {
  const from = vnDate(vnParts(START).year, 1, 1);
  const rows: [string, string, string | null, string][] = [
    ["SALE_COMMISSION_RATE", "0.05", "tỷ lệ", "Hoa hồng sale trên tiền thực thu"],
    ["PT_COMMISSION_RATE", "0.4", "tỷ lệ", "Hoa hồng PT trên đơn giá buổi"],
    ["MAX_DISCOUNT_RATE", "0.2", "tỷ lệ", "Giảm giá tối đa trên giá niêm yết"],
    ["FREEZE_MIN_DAYS", "7", "ngày", "Số ngày bảo lưu tối thiểu mỗi lần"],
    ["FREEZE_MAX_DAYS", "30", "ngày", "Tổng số ngày bảo lưu tối đa của một gói"],
    ["FREEZE_MAX_TIMES", "2", "lần", "Số lần bảo lưu tối đa của một gói"],
    ["GYM_ADDRESS", "123 Nguyễn Trãi, Thanh Xuân, Hà Nội", null, "Địa chỉ in trên phiếu thu"],
    ["GYM_PHONE", "024 3999 8888", null, "Điện thoại in trên phiếu thu, hotline trên trang tư vấn"],
    ["GYM_OPEN_HOURS", "05:30 - 22:00 hằng ngày", null, "Giờ mở cửa hiển thị cho khách trên trang tư vấn"],
    ["STANDARD_WORK_DAYS", "26", "ngày", "Ngày công chuẩn tháng"],
    ["WORK_START_TIME", "08:00", "giờ", "Giờ bắt đầu ca để tính đi muộn"],
    ["LATE_GRACE_MINUTES", "10", "phút", "Số phút đi muộn được miễn"],
    ["ATTENDANCE_BONUS", "300000", "đồng/tháng", "Thưởng chuyên cần tối đa"],
    ["ATTENDANCE_BONUS_DEDUCT_PER_LATE", "50000", "đồng/lần", "Mức giảm thưởng chuyên cần mỗi lần đi muộn"],
    ["EXPIRY_WARNING_DAYS", "7", "ngày", "Ngưỡng cảnh báo sắp hết hạn"],
    ["RENEWAL_GRACE_DAYS", "15", "ngày", "Số ngày chờ sau khi gói hết hạn, đăng ký lại trong thời gian này vẫn tính là gia hạn"],
    ["RISK_ABSENT_DAYS_MEDIUM", "7", "ngày", "Số ngày không đến tập để xếp nguy cơ trung bình"],
    ["RISK_ABSENT_DAYS_HIGH", "14", "ngày", "Số ngày không đến tập để xếp nguy cơ cao"],
    ["RISK_RECENT_DAYS", "14", "ngày", "Số ngày gần nhất dùng tính tần suất tập hiện tại"],
    ["RISK_BASELINE_DAYS", "42", "ngày", "Số ngày trước đó dùng làm tần suất tập nền của chính hội viên"],
    ["RISK_DROP_RATE", "0.5", "tỷ lệ", "Mức giảm tần suất tập so với tần suất nền để xếp nguy cơ trung bình"],
    ["GYM_NAME", "MQ Fitness", null, "Tên phòng gym hiển thị"],
    ["LOGIN_MAX_FAILS", "5", "lần", "Số lần đăng nhập sai liên tiếp của một tài khoản từ một IP trước khi tạm khóa"],
    ["LOGIN_MAX_FAILS_PER_IP", "20", "lần", "Số lần đăng nhập sai từ một IP (mọi tài khoản) trước khi tạm khóa IP"],
    ["LOGIN_LOCK_MINUTES", "15", "phút", "Cửa sổ đếm và thời gian tạm khóa đăng nhập"],
    ["PORTAL_ACTIVATION_HOURS", "48", "giờ", "Thời hạn của mã kích hoạt cổng hội viên"],
    ["QR_TTL_SECONDS", "60", "giây", "Thời hạn của một mã QR check-in trên cổng hội viên"],
    ["SELF_BOOKING_DAYS_AHEAD", "7", "ngày", "Hội viên tự đặt lớp trước tối đa bao nhiêu ngày"],
    ["SELF_CANCEL_HOURS", "2", "giờ", "Hội viên tự hủy chỗ muộn nhất trước giờ lớp bắt đầu"],
    ["PT_ABSENCE_NOTICE_HOURS", "12", "giờ", "Hội viên báo nghỉ buổi PT trước giờ tập ít nhất bao nhiêu giờ thì không bị trừ buổi"],
    ["PT_NO_SHOW_CHARGE", "1", "1 = có, 0 = không", "Hội viên vắng buổi PT không báo trước thì trừ một buổi của gói"],
    ["PT_NO_SHOW_COMMISSION_SHARE", "1", "tỷ lệ", "Phần hoa hồng PT được hưởng cho buổi hội viên vắng bị trừ (1 = đủ như buổi dạy, 0.5 = một nửa, 0 = không)"],
    ["FEEDBACK_WINDOW_DAYS", "7", "ngày", "Số ngày sau buổi tập hội viên được gửi hoặc sửa đánh giá"],
    ["FEEDBACK_MIN_MEMBERS", "3", "hội viên", "Số hội viên đã đánh giá tối thiểu để huấn luyện viên xem được điểm và nhận xét về mình"],
  ];
  for (const [key, value, unit, description] of rows) {
    await db.setting.create({ data: { key, value, unit, description, effectiveFrom: from } });
  }
  // Minh họa mốc hiệu lực: từ đầu tháng hiện tại hoa hồng sale tăng lên 6%
  const p = vnParts(T);
  await db.setting.create({
    data: {
      key: "SALE_COMMISSION_RATE",
      value: "0.06",
      unit: "tỷ lệ",
      description: "Hoa hồng sale trên tiền thực thu (điều chỉnh tăng)",
      effectiveFrom: vnDate(p.year, p.month, 1),
    },
  });
}

/**
 * Cổng hội viên (BR-28): HV đầu tiên còn gói thời hạn, không nợ, chưa vào tập hôm nay -> demo trọn luồng QR và đặt lớp.
 * Mật khẩu demo 123456, giống tài khoản nhân viên mẫu.
 */
async function seedPortalAccounts() {
  const list = await db.member.findMany({
    where: {
      status: "ACTIVE",
      subscriptions: { some: { status: "ACTIVE", packageType: "MEMBERSHIP", startDate: { lte: T }, endDate: { gte: addDays(T, 10) } } },
      checkIns: { none: { checkInAt: { gte: T } } },
    },
    orderBy: { id: "asc" },
    take: 3,
  });
  const passwordHash = await bcrypt.hash("123456", 10);
  for (const m of list) await db.memberAccount.create({ data: { memberId: m.id, passwordHash } });
  return list.map((m) => m.code);
}

/**
 * Yêu cầu lịch tập mẫu (BR-34): hội viên có gói PT còn nhiều buổi xin tập cố định Thứ 2, 4, 6 lúc 18:00.
 * Không gọi rand() và không phát sinh tiền, nên các số liệu mẫu khác giữ nguyên.
 */
async function seedPtRequest() {
  const subs = await db.subscription.findMany({
    where: { status: "ACTIVE", packageType: "PT", endDate: { gte: addDays(T, 21) } },
    include: { member: { include: { portalAccount: true } } },
    orderBy: { id: "asc" },
  });
  const sub = subs.sort((a, b) => (b.sessionsTotal! - b.sessionsUsed) - (a.sessionsTotal! - a.sessionsUsed))[0];
  if (!sub?.trainerId || sub.sessionsUsed >= sub.sessionsTotal!) return null;
  if (!sub.member.portalAccount) await db.memberAccount.create({ data: { memberId: sub.memberId, passwordHash: await bcrypt.hash("123456", 10) } });
  await submitRequest({
    memberId: sub.memberId, subscriptionId: sub.id, actorName: sub.member.fullName, trainerId: sub.trainerId, fromDate: addDays(T, 1),
    pattern: { weekdays: [1, 3, 5], startTime: "18:00", durationMin: 60 }, note: "Thứ 6 em có thể trễ 15 phút",
  });
  return sub.member.code;
}

/** Tin hội viên mẫu (BR-39): một tin đang chờ, một tin đã trả lời. Không gọi rand(). */
async function seedContacts(codes: string[]) {
  const members = await db.member.findMany({ where: { code: { in: codes } }, orderBy: { id: "asc" } });
  const [a, b] = members;
  if (!a || !b) return;
  await createContact({ memberId: a.id, actorName: a.fullName, kind: "FREEZE", body: "Tuần sau em đi công tác 10 ngày, em muốn bảo lưu gói thì làm thế nào ạ?" });
  const t = await createContact({ memberId: b.id, actorName: b.fullName, kind: "FEEDBACK", body: "Máy chạy bộ số 3 kêu to, nhờ phòng gym kiểm tra giúp." });
  await staffReply(t.id, "Trần Thị Lan", "Cảm ơn anh/chị đã báo. Kỹ thuật sẽ kiểm tra máy trong hôm nay.", t.messages[0].id);
}

/**
 * Đánh giá mẫu (BR-40): khoảng một phần ba số buổi đã tập trong 45 ngày qua. Chừa các hội viên có tài khoản cổng mẫu để còn buổi
 * chưa chấm mà thử. Không gọi rand() nên các dữ liệu mẫu khác giữ nguyên.
 */
const FEEDBACK_SAMPLES: [session: number, trainer: number, comment: string | null][] = [
  [5, 5, "Người dạy nhiệt tình, chỉnh tư thế kỹ"], [4, 5, null], [5, 4, null], [4, 4, "Buổi tập vừa sức"], [3, 4, "Phòng hơi nóng, nên bật thêm quạt"],
  [5, 5, null], [2, 4, "Lớp đông quá, thiếu thảm"], [4, 5, "Sẽ tập tiếp"], [4, 2, "Người dạy đến muộn 10 phút"], [5, 5, null], [3, 3, null],
];
async function seedFeedback(memberCode?: string) {
  // Hội viên mẫu đầu tiên luôn có một lớp vừa tập xong, để có buổi chờ đánh giá dù chạy seed vào ngày nào
  const hv = memberCode && (await db.member.findUnique({ where: { code: memberCode } }));
  if (hv) {
    const recent = await db.classSession.findFirst({
      where: { status: "DONE", startAt: { gte: addDays(T, -5) }, endAt: { lte: new Date() }, bookings: { none: { memberId: hv.id } } },
      orderBy: { startAt: "desc" },
    });
    if (recent) await db.classBooking.create({ data: { sessionId: recent.id, memberId: hv.id, status: "ATTENDED" } });
  }
  const from = addDays(T, -45);
  const member = { portalAccount: null };
  const [classes, pts] = await Promise.all([
    db.classBooking.findMany({ where: { status: "ATTENDED", member, session: { startAt: { gte: from }, endAt: { lte: new Date() } } }, include: { session: true }, orderBy: { id: "asc" } }),
    db.ptSession.findMany({ where: { status: "DONE", member, startAt: { gte: from, lte: new Date() } }, orderBy: { id: "asc" } }),
  ]);
  const all = [
    ...classes.map((b) => ({ bookingId: b.id, memberId: b.memberId, trainerId: b.session.trainerId, sessionAt: b.session.startAt })),
    ...pts.map((p) => ({ ptSessionId: p.id, memberId: p.memberId, trainerId: p.trainerId, sessionAt: p.startAt })),
  ];
  for (const [i, s] of all.filter((_, i) => i % 3 === 0).entries()) {
    const [sessionRating, trainerRating, comment] = FEEDBACK_SAMPLES[i % FEEDBACK_SAMPLES.length];
    // Phần lớn hội viên chỉ chấm sao; nhận xét về lớp không gắn vào buổi PT
    const say = Math.floor(i / FEEDBACK_SAMPLES.length) % 3 === 0 && !("ptSessionId" in s && comment?.startsWith("Lớp")) ? comment : null;
    await db.feedback.create({ data: { ...s, sessionRating, trainerRating, comment: say, createdAt: notFuture(new Date(s.sessionAt.getTime() + 3 * 3600_000)) } });
  }
}

/** Khách tiềm năng mẫu (BR-41): trễ hẹn, hẹn hôm nay, hẹn sau, đã đồng ý, không mua. */
async function seedProspects() {
  const T = today();
  const owner = async (username: string) => (await db.user.findUniqueOrThrow({ where: { username }, include: { employee: true } })).employee!;
  const [s1, s2] = [await owner("sale1"), await owner("sale2")];
  const pkg = async (name: string) => (await db.package.findFirst({ where: { name } }))?.id ?? null;
  const add = async (o: typeof s1, fullName: string, phone: string, packageName: string, note: string | null, addedAgo: number, next: number) =>
    createProspect({ fullName, phone, packageId: await pkg(packageName), note, ownerId: o.id, nextCallAt: addDays(T, next - addedAgo), consent: true }, addDays(T, -addedAgo));
  const call = (p: { id: number }, o: typeof s1, ago: number, result: CallResult, next: number | null, note: string | null) =>
    recordCall({ id: p.id, result, nextCallAt: next === null ? null : addDays(T, next), note, actorName: o.fullName }, undefined, new Date(addDays(T, -ago).getTime() + 10 * 3_600_000));
  const a = await add(s1, "Phan Quốc Bảo", "0868000201", "Gói 6 tháng", "Muốn giảm cân, tập buổi tối", 6, 2);
  await call(a, s1, 4, "NO_ANSWER", -1, null);
  const b = await add(s1, "Đinh Thảo Vy", "0868000202", "Yoga 1 tháng", "Hỏi lịch lớp sáng", 3, 1);
  await call(b, s1, 2, "CALL_BACK", 0, "Đang so giá với phòng khác, hẹn gọi lại hôm nay");
  await add(s1, "Tạ Minh Khôi", "0868000203", "Gói 1 tháng", null, 1, 4);
  const d = await add(s1, "Châu Ngọc Diệp", "0868000204", "Gói 3 tháng", "Đi cùng bạn", 5, 2);
  await call(d, s1, 1, "AGREED", null, "Chiều nay ghé quầy đóng tiền");
  const e = await add(s2, "Mạc Đức Huy", "0868000205", "Gói 1 tháng", null, 8, 3);
  await call(e, s2, 5, "LOST", null, "Nhà xa phòng tập");
  await add(s2, "La Hồng Nhung", "0868000206", "PT 12 buổi", "Muốn HLV nữ", 2, 2);
}

/** Hai đăng ký trực tuyến đang chờ duyệt (BR-36): một người chọn gói tập tự do kèm Yoga, một người chọn gói PT. Không gọi rand(), không phát sinh tiền. */
const REG_PASSWORD = "matkhau123"; // mật khẩu cổng của hai khách mẫu, đăng nhập được sau khi duyệt
async function seedRegistrations() {
  const pkgs = await db.package.findMany({ orderBy: { id: "asc" } });
  const id = (type: string) => pkgs.find((p) => p.type === type)!.id;
  await submitRegistration({ fullName: "Trịnh Hoài An", phone: "0868000101", packageIds: [id("MEMBERSHIP"), pkgs.find((p) => p.name === "Yoga 1 tháng")!.id], weekdays: [2, 4, 6], startTime: "06:30", note: null, consent: true, password: REG_PASSWORD });
  await submitRegistration({ fullName: "Lương Gia Hân", phone: "0868000102", packageIds: [id("PT")], weekdays: [1, 3, 5], startTime: "14:00", note: "Lần đầu tập gym, muốn HLV nữ", consent: true, password: REG_PASSWORD });
}

async function seedEmployees() {
  const hash = await bcrypt.hash("123456", 10);
  const list = [
    { fullName: "Nguyễn Văn Quang", gender: "M", position: "MANAGER", baseSalary: 15_000_000, allowance: 1_000_000, user: ["admin", "ADMIN"] },
    { fullName: "Trần Thị Lan", gender: "F", position: "RECEPTIONIST", baseSalary: 6_500_000, allowance: 500_000, user: ["letan", "RECEPTIONIST"] },
    { fullName: "Phạm Thu Hà", gender: "F", position: "RECEPTIONIST", baseSalary: 6_500_000, allowance: 500_000, user: ["letan2", "RECEPTIONIST"] },
    { fullName: "Lê Minh Châu", gender: "F", position: "ACCOUNTANT", baseSalary: 9_000_000, allowance: 700_000, user: ["ketoan", "ACCOUNTANT"] },
    { fullName: "Hoàng Đức Mạnh", gender: "M", position: "TRAINER", baseSalary: 7_000_000, allowance: 500_000, user: ["pt1", "TRAINER"] },
    { fullName: "Vũ Ngọc Anh", gender: "F", position: "TRAINER", baseSalary: 7_000_000, allowance: 500_000, user: ["pt2", "TRAINER"] },
    { fullName: "Đỗ Quốc Bảo", gender: "M", position: "TRAINER", baseSalary: 7_000_000, allowance: 500_000, user: ["pt3", "TRAINER"] },
    { fullName: "Bùi Thanh Tùng", gender: "M", position: "SALES", baseSalary: 6_000_000, allowance: 300_000, user: ["sale1", "SALES"] },
    { fullName: "Đặng Mai Phương", gender: "F", position: "SALES", baseSalary: 6_000_000, allowance: 300_000, user: ["sale2", "SALES"] },
  ] as const;
  const out = [];
  for (const [i, e] of list.entries()) {
    const emp = await db.employee.create({
      data: {
        code: `NV${String(i + 1).padStart(3, "0")}`,
        fullName: e.fullName,
        gender: e.gender,
        phone: `09${String(10000000 + i * 1234567).slice(0, 8)}`,
        position: e.position,
        baseSalary: e.baseSalary,
        allowance: e.allowance,
        startDate: addDays(START, -400 + i * 20),
      },
    });
    if (e.user) {
      await db.user.create({ data: { username: e.user[0], passwordHash: hash, role: e.user[1], employeeId: emp.id } });
    }
    out.push(emp);
  }
  return out;
}

async function seedPackages() {
  const rows = [
    ["Gói 1 tháng", "MEMBERSHIP", 30, null, 600_000],
    ["Gói 3 tháng", "MEMBERSHIP", 90, null, 1_600_000],
    ["Gói 6 tháng", "MEMBERSHIP", 180, null, 3_000_000],
    ["Gói 12 tháng", "MEMBERSHIP", 365, null, 5_400_000],
    ["PT 12 buổi", "PT", 60, 12, 3_600_000],
    ["PT 24 buổi", "PT", 120, 24, 6_600_000],
  ] as const;
  const out = [];
  for (const [i, [name, type, durationDays, sessions, price]] of rows.entries()) {
    out.push(
      await db.package.create({
        data: { code: `GOI${String(i + 1).padStart(2, "0")}`, name, type, durationDays, sessions, price },
      }),
    );
  }
  await db.package.create({
    data: { code: "GOI07", name: "Gói 1 tháng (khuyến mãi hè)", type: "MEMBERSHIP", durationDays: 30, price: 450_000, isActive: false },
  });
  return out;
}

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương"];
const DEM_M = ["Văn", "Minh", "Đức", "Quốc", "Thành", "Hữu", "Gia"];
const DEM_F = ["Thị", "Ngọc", "Thu", "Thanh", "Mai", "Kim", "Bảo"];
const TEN_M = ["An", "Bình", "Cường", "Dũng", "Hải", "Hiếu", "Khoa", "Long", "Nam", "Phúc", "Sơn", "Tuấn", "Việt", "Huy", "Khánh"];
const TEN_F = ["Anh", "Chi", "Dung", "Giang", "Hạnh", "Hương", "Linh", "My", "Nhung", "Oanh", "Quỳnh", "Trang", "Uyên", "Vy", "Yến"];

async function main() {
  console.log("Xóa dữ liệu cũ...");
  await clear();
  await seedSettings();
  const emps = await seedEmployees();
  const pkgs = await seedPackages();
  const receptionists = emps.filter((e) => e.position === "RECEPTIONIST");
  const trainers = emps.filter((e) => e.position === "TRAINER");
  const sellers = emps.filter((e) => e.position === "SALES" || e.position === "RECEPTIONIST");

  console.log("Hội viên, đăng ký, thu tiền...");
  const memberships = pkgs.filter((p) => p.type === "MEMBERSHIP");
  const ptPkgs = pkgs.filter((p) => p.type === "PT");
  const N = 90;
  const ptSubs: { id: number; startDate: Date; trainerId: number }[] = [];
  const pendingDebts: { subId: number; remain: number; payDay: Date }[] = [];

  for (let i = 0; i < N; i++) {
    const female = chance(0.5);
    const fullName = `${pick(HO)} ${pick(female ? DEM_F : DEM_M)} ${pick(female ? TEN_F : TEN_M)}`;
    const joinDay = addDays(START, Math.floor(rand() * DAYS_BACK));
    const member = await db.member.create({
      data: {
        code: `HV${String(i + 1).padStart(4, "0")}`,
        fullName,
        gender: female ? "F" : "M",
        birthDate: vnDate(1975 + Math.floor(rand() * 30), 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 28)),
        phone: `09${String(Math.floor(10000000 + rand() * 89999999))}`.slice(0, 10),
        email: chance(0.6) ? `hoivien${i + 1}@example.com` : null,
        address: pick(["Q. Cầu Giấy, Hà Nội", "Q. Đống Đa, Hà Nội", "Q. Thanh Xuân, Hà Nội", "Q. Hai Bà Trưng, Hà Nội"]),
        joinedAt: notFuture(at(joinDay, 9)),
      },
    });

    // Gói đầu tiên; một phần hội viên gia hạn khi hết hạn; khoảng 25% mua thêm PT
    let start = joinDay;
    let first = true;
    while (start <= T) {
      const pkg = first ? pick([memberships[0], memberships[0], memberships[1], memberships[1], memberships[2], memberships[3]]) : pick(memberships.slice(0, 2));
      const createdAt = notFuture(at(start, 8 + Math.floor(rand() * 11), Math.floor(rand() * 60)));
      const discount = chance(0.3) ? Math.round((pkg.price * pick([0.05, 0.1, 0.15])) / 1000) * 1000 : 0;
      const finalAmount = pkg.price - discount;
      const partial = chance(0.25);
      const firstPay = partial ? Math.round(finalAmount / 2 / 1000) * 1000 : finalAmount;
      const sub = await db.$transaction((tx) =>
        createSubscriptionTx(tx, {
          memberId: member.id,
          packageId: pkg.id,
          startDate: start,
          discount,
          saleEmployeeId: pick(sellers).id,
          trainerId: null,
          initialPayment: firstPay,
          paymentMethod: pick(["CASH", "TRANSFER", "TRANSFER", "CARD"]),
          receivedById: pick(receptionists).id,
          createdAt,
        }),
      );
      if (partial) pendingDebts.push({ subId: sub.id, remain: finalAmount - firstPay, payDay: addDays(start, 10 + Math.floor(rand() * 25)) });

      if (first && chance(0.28)) {
        const ptPkg = pick(ptPkgs);
        const trainer = pick(trainers);
        const ptSub = await db.$transaction((tx) =>
          createSubscriptionTx(tx, {
            memberId: member.id,
            packageId: ptPkg.id,
            startDate: start,
            discount: 0,
            saleEmployeeId: trainer.id,
            trainerId: trainer.id,
            initialPayment: ptPkg.price,
            paymentMethod: "TRANSFER",
            receivedById: pick(receptionists).id,
            createdAt: notFuture(at(start, 19, 30)),
          }),
        );
        ptSubs.push({ id: ptSub.id, startDate: start, trainerId: trainer.id });
      }
      first = false;
      const next = addDays(sub.endDate, 1 + Math.floor(rand() * 5));
      if (!chance(0.65)) break; // 35% không gia hạn
      start = next;
    }
  }

  // Thu nốt công nợ (một phần vẫn để nợ để demo)
  for (const d of pendingDebts) {
    if (d.payDay < T && chance(0.6)) {
      await createPayment({ subscriptionId: d.subId, amount: d.remain, method: "CASH", paidAt: at(d.payDay, 18), receivedById: pick(receptionists).id, note: "Thu nốt" });
    }
  }

  console.log("Lịch lớp nhóm...");
  const classTypes = [];
  for (const [name, color] of [["Yoga", "#16a34a"], ["Zumba", "#db2777"], ["Spinning", "#2563eb"], ["Body Pump", "#ea580c"], ["Boxing", "#7c3aed"], ["Kickboxing", "#dc2626"]]) {
    classTypes.push(await db.classType.create({ data: { name, color, description: `Lớp ${name} 60 phút` } }));
  }
  // Mẫu lịch tuần: [thứ (1=Thứ 2..6=Thứ 7), giờ, loại lớp, HLV]
  const weekly: [number, number, number, number][] = [
    [1, 6, 0, 1], [1, 18, 2, 0], [2, 18, 1, 1], [3, 6, 0, 1], [3, 19, 3, 2],
    [4, 18, 1, 1], [5, 18, 4, 2], [6, 8, 0, 1], [6, 17, 2, 0],
  ];
  const memberIds = (await db.member.findMany({ select: { id: true } })).map((m) => m.id);
  for (let d = -28; d <= 13; d++) {
    const day = addDays(T, d);
    const wd = vnParts(day).weekday;
    for (const [w, h, ct, tr] of weekly) {
      if (w !== wd) continue;
      const startAt = at(day, h);
      const past = d < 0;
      const s = await db.classSession.create({
        data: {
          classTypeId: classTypes[ct].id,
          trainerId: trainers[tr].id,
          room: ct === 2 ? "Phòng Spinning" : "Phòng Group X",
          startAt,
          endAt: new Date(startAt.getTime() + 60 * 60_000),
          capacity: 20,
          status: past ? "DONE" : "SCHEDULED",
        },
      });
      const n = 6 + Math.floor(rand() * 12);
      const picked = new Set<number>();
      while (picked.size < n) picked.add(pick(memberIds));
      for (const memberId of picked) {
        await db.classBooking.create({
          data: { sessionId: s.id, memberId, status: past ? (chance(0.85) ? "ATTENDED" : "NO_SHOW") : "BOOKED" },
        });
      }
    }
  }

  console.log("Buổi PT...");
  // Mỗi HLV có các khung giờ PT cố định, tránh trùng lớp nhóm
  const ptSlots = [7, 9, 10, 15, 16, 20];
  for (const s of ptSubs) {
    const sub = await db.subscription.findUniqueOrThrow({ where: { id: s.id } });
    let day = addDays(s.startDate, 1);
    let count = 0;
    while (count < (sub.sessionsTotal ?? 0) && day <= addDays(T, 7) && day <= sub.endDate) {
      const wd = vnParts(day).weekday;
      if (wd !== 0 && chance(0.4)) {
        const startAt = at(day, pick(ptSlots));
        try {
          const pt = await createPtSession({ subscriptionId: s.id, startAt, durationMin: 60 });
          count++;
          if (startAt < new Date()) {
            if (chance(0.92)) await completePtSession(pt.id);
            else if (chance(0.5)) await markPtNoShow(pt.id);
            else await cancelPtSession(pt.id, "GYM");
          }
        } catch {
          // Trùng lịch HLV: bỏ qua khung giờ này
        }
      }
      day = addDays(day, 1);
    }
  }

  console.log("Check-in...");
  const subsAll = await db.subscription.findMany({ where: { status: { not: "CANCELLED" } }, include: { package: true } });
  const checkins: { memberId: number; subscriptionId: number; checkInAt: Date; checkOutAt: Date | null }[] = [];
  for (let d = DAYS_BACK; d >= 0; d--) {
    const day = addDays(T, -d);
    const seen = new Set<number>();
    for (const s of subsAll) {
      if (s.package.type !== "MEMBERSHIP" || s.startDate > day || s.endDate < day || seen.has(s.memberId)) continue;
      if (!chance(0.32)) continue;
      seen.add(s.memberId);
      const hour = pick([6, 6, 7, 7, 8, 9, 11, 12, 16, 17, 17, 18, 18, 18, 19, 19, 20, 21]);
      const inAt = at(day, hour, Math.floor(rand() * 60));
      if (inAt > new Date()) continue;
      const outAt = new Date(inAt.getTime() + (60 + Math.floor(rand() * 60)) * 60_000);
      checkins.push({ memberId: s.memberId, subscriptionId: s.id, checkInAt: inAt, checkOutAt: d === 0 && chance(0.5) ? null : outAt });
    }
  }
  await db.checkIn.createMany({ data: checkins });

  console.log("Chấm công nhân viên...");
  for (let d = DAYS_BACK; d >= 1; d--) {
    const day = addDays(T, -d);
    if (vnParts(day).weekday === 0) continue; // nghỉ Chủ nhật
    for (const e of emps) {
      const r = rand();
      if (r < 0.015) {
        await saveAttendance({ employeeId: e.id, workDate: day, status: "ABSENT", checkIn: null, checkOut: null });
      } else if (r < 0.04) {
        await saveAttendance({ employeeId: e.id, workDate: day, status: "LEAVE", checkIn: null, checkOut: null, note: "Nghỉ việc riêng" });
      } else {
        const late = chance(0.07);
        const inAt = at(day, late ? 8 : 7, late ? 15 + Math.floor(rand() * 30) : 40 + Math.floor(rand() * 25));
        await saveAttendance({ employeeId: e.id, workDate: day, status: "PRESENT", checkIn: inAt, checkOut: at(day, 17, Math.floor(rand() * 30)) });
      }
    }
  }

  console.log("Bảng lương các kỳ trước...");
  const current = periodOf(T);
  for (const k of [-3, -2, -1]) {
    const period = addMonthsPeriod(current, k);
    if (period < periodOf(START)) continue;
    await computePayroll(period);
    if (k <= -2) await approvePayroll(period);
  }

  await seedClassPackages(trainers[2].id);

  console.log("Bảo lưu gói và nhật ký mẫu...");
  await seedFreezesAndAudit();
  await seedRiskMembers();

  const portal = await seedPortalAccounts();
  const ptDemo = await seedPtRequest();
  await seedRegistrations();
  await seedContacts(portal);
  await seedFeedback(portal[0]);
  await seedProspects();

  const counts = {
    members: await db.member.count(),
    subscriptions: await db.subscription.count(),
    payments: await db.payment.count(),
    checkins: await db.checkIn.count(),
    ptSessions: await db.ptSession.count(),
    commissions: await db.commission.count(),
  };
  console.log("Hoàn tất:", counts);
  console.log("Tài khoản demo (mật khẩu 123456): admin, letan, ketoan, pt1, sale1");
  console.log(`Cổng hội viên /hoi-vien (mật khẩu 123456): ${portal.join(", ")}`);
  if (ptDemo) console.log(`Hội viên có gói PT và một yêu cầu lịch tập đang chờ (mật khẩu 123456): ${ptDemo}`);
}

/**
 * Gói lớp nhóm bán riêng và lịch Kickboxing (BR-38). Các đăng ký mẫu ở trên coi như bán trước khi có quy tắc này nên giữ
 * quyền vào mọi lớp, giống bản đang chạy sau khi nâng cấp. Không gọi rand().
 */
async function seedClassPackages(trainerId: number) {
  await db.subscription.updateMany({ data: { classAccess: ALL_CLASSES } });
  const types = await db.classType.findMany();
  const typeId = (name: string) => types.find((t) => t.name === name)!.id;
  for (const [code, name, price] of [["GOI08", "Yoga", 500_000], ["GOI09", "Kickboxing", 600_000]] as const) {
    await db.package.create({ data: { code, name: `${name} 1 tháng`, type: "MEMBERSHIP", durationDays: 30, price, gymAccess: false, classAccess: String(typeId(name)) } });
  }
  for (let d = 0; d <= 13; d++) {
    const day = addDays(T, d);
    if (![2, 4].includes(vnParts(day).weekday)) continue;
    const startAt = at(day, 19);
    await db.classSession.create({ data: { classTypeId: typeId("Kickboxing"), trainerId, room: "Phòng Group X", startAt, endAt: new Date(startAt.getTime() + 60 * 60_000), capacity: 20 } });
  }
}

/**
 * Mẫu cho báo cáo giữ chân (BR-29): vài hội viên thôi đến tập từ 10–20 ngày trước. Check-in ở trên sinh ngẫu nhiên đều
 * nên gần như không có ai nghỉ dài. Không gọi rand() để các dữ liệu mẫu khác giữ nguyên.
 */
async function seedRiskMembers() {
  const members = await db.member.findMany({
    where: {
      subscriptions: {
        some: { packageType: "MEMBERSHIP", status: "ACTIVE", startDate: { lte: addDays(T, -35) }, endDate: { gte: T }, freezes: { none: {} } },
        none: { packageType: "PT" },
      },
    },
    orderBy: { id: "asc" },
    take: 5,
  });
  for (const [i, days] of [20, 16, 15, 11, 10].entries()) {
    if (!members[i]) break;
    const from = addDays(T, -days);
    await db.checkIn.deleteMany({ where: { memberId: members[i].id, checkInAt: { gte: from } } });
    await db.classBooking.updateMany({ where: { memberId: members[i].id, status: "ATTENDED", session: { startAt: { gte: from } } }, data: { status: "NO_SHOW" } });
  }
}

/** Bảo lưu mẫu: 1 gói đang bảo lưu, 1 gói đã bảo lưu xong; nhật ký thao tác mẫu. */
async function seedFreezesAndAudit() {
  const actives = await db.subscription.findMany({
    where: { status: "ACTIVE", package: { type: "MEMBERSHIP" }, startDate: { lte: addDays(T, -20) }, endDate: { gte: addDays(T, 40) } },
    orderBy: { id: "asc" },
    take: 2,
  });
  const admin = await db.user.findUnique({ where: { username: "letan" } });
  const plans = [
    { from: addDays(T, -3), days: 14, reason: "Đi công tác nước ngoài", status: "ACTIVE" },
    { from: addDays(T, -15), days: 7, reason: "Ốm, có giấy khám bệnh", status: "ACTIVE" },
  ];
  for (const [i, sub] of actives.entries()) {
    const pl = plans[i];
    // Không để buổi tập trùng kỳ bảo lưu
    const toDate = addDays(pl.from, pl.days - 1);
    await db.checkIn.deleteMany({ where: { subscriptionId: sub.id, checkInAt: { gte: pl.from, lt: addDays(toDate, 1) } } });
    await db.subscriptionFreeze.create({
      data: { subscriptionId: sub.id, fromDate: pl.from, toDate, days: pl.days, reason: pl.reason, status: pl.status, createdById: admin?.id ?? null, createdAt: pl.from },
    });
    await db.subscription.update({ where: { id: sub.id }, data: { endDate: addDays(sub.endDate, pl.days) } });
  }
  await syncSubscriptionStatuses();

  const users = await db.user.findMany({ include: { employee: true } });
  const u = (name: string) => users.find((x) => x.username === name)!;
  const rows: { user: string; action: string; entity: string; summary: string; ago: number }[] = [
    { user: "admin", action: "LOGIN", entity: "User", summary: "Đăng nhập thành công", ago: 300 },
    { user: "letan", action: "LOGIN", entity: "User", summary: "Đăng nhập thành công", ago: 240 },
    { user: "letan", action: "CREATE", entity: "Member", summary: "Thêm hội viên mới", ago: 200 },
    { user: "letan", action: "CREATE", entity: "Payment", summary: "Lập phiếu thu", ago: 190 },
    { user: "letan", action: "PRINT", entity: "Payment", summary: "In phiếu thu", ago: 189 },
    { user: "ketoan", action: "LOGIN", entity: "User", summary: "Đăng nhập thành công", ago: 120 },
    { user: "ketoan", action: "COMPUTE", entity: "Payroll", summary: "Tính lương kỳ trước", ago: 100 },
    { user: "sale1", action: "LOGIN", entity: "User", summary: "Đăng nhập thành công", ago: 60 },
  ];
  for (const r of rows) {
    const x = u(r.user);
    await db.auditLog.create({
      data: { at: new Date(Date.now() - r.ago * 60_000), userId: x.id, username: x.username, role: x.role, action: r.action, entity: r.entity, summary: r.summary, ip: "127.0.0.1" },
    });
  }
  await db.auditLog.create({
    data: { at: new Date(Date.now() - 250 * 60_000), username: "letan", action: "LOGIN_FAIL", entity: "User", summary: "Sai mật khẩu", ip: "127.0.0.1" },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
