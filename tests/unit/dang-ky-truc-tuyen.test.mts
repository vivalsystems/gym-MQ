/** ADR-016: BR-36 đăng ký hội viên trực tuyến, BR-37 phiếu thu giả định. */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("dang-ky-truc-tuyen");
const { today, addDays, vnParts, periodOf } = await import("../../src/lib/dates");
const { approveRegistration, normalizePhone, pendingRegistrationCount, rejectRegistration, staffRegistrations, submitRegistration } = await import("../../src/lib/services/registration");
const { activatePortal, verifyPortalLogin } = await import("../../src/lib/services/portal-account");
const { checkIn } = await import("../../src/lib/services/checkin");
const { createPayment, voidPayment } = await import("../../src/lib/services/payment");
const { paidAmount } = await import("../../src/lib/services/subscription");
const { dashboardStats, periodReport, revenueByMonth } = await import("../../src/lib/services/report");
const { deferredRevenueReport } = await import("../../src/lib/services/doanh-thu-chua-thuc-hien");
const { BusinessError } = await import("../../src/lib/services/errors");

const T = today();
const PERIOD = periodOf(T);
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
const staff = { name: "Lễ tân", employeeId: null };
let base: Awaited<ReturnType<typeof seedBasics>>;
let n = 0;
before(async () => { base = await seedBasics(db); });

const form = (over: object = {}) => ({
  fullName: "Khách Mới", phone: `0955${String(++n).padStart(6, "0")}`, packageIds: [base.month.id], weekdays: [1, 3, 5], startTime: "18:00", note: null, consent: true, password: "matkhau-moi", ...over,
});
async function send(over: object = {}) {
  const f = form(over);
  assert.equal(await submitRegistration(f), true);
  return db.onlineRegistration.findUniqueOrThrow({ where: { openPhone: normalizePhone(f.phone) } });
}
const approve = (id: number, over: object = {}) => approveRegistration({ id, packageIds: [base.month.id], startDate: T, trainerId: null, ptPattern: null, staff, ...over });

describe("BR-36: khách gửi đăng ký", () => {
  test("Ghi đăng ký chờ, chuẩn hóa số điện thoại, lưu thời điểm và phiên bản đồng ý; chưa sinh hội viên", async () => {
    const members = await db.member.count();
    const r = await send({ phone: "+84 912.345.678", fullName: "  Lê   Thị B " });
    assert.deepEqual([r.phone, r.fullName, r.status, r.weekdays], ["0912345678", "Lê Thị B", "PENDING", "1,3,5"]);
    assert.ok(r.consentAt && r.consentVersion);
    assert.equal(await db.member.count(), members);
  });

  test("Thiếu đồng ý, sai số điện thoại, không chọn thứ, gói ngừng bán: từ chối", async () => {
    await rejects(submitRegistration(form({ consent: false })), /đồng ý/);
    await rejects(submitRegistration(form({ phone: "12345" })), /10 chữ số/);
    await rejects(submitRegistration(form({ weekdays: [] })), /một thứ/);
    const off = await db.package.create({ data: { code: "GOI99", name: "Cũ", type: "MEMBERSHIP", durationDays: 30, price: 1000, isActive: false } });
    await rejects(submitRegistration(form({ packageIds: [off.id] })), /đang bán/);
  });

  test("Nhập sai nhiều chỗ: báo đủ các lỗi trong một lần gửi", async () => {
    const e = await submitRegistration(form({ fullName: " ", phone: "012345678", password: "ngan", confirm: "khac", packageIds: [], weekdays: [], consent: false })).catch((x: Error) => x);
    assert.ok(e instanceof BusinessError);
    assert.match(e.message, /^Cần sửa 7 chỗ:/);
    for (const m of [/họ tên/, /10 chữ số/, /tối thiểu 8/, /không khớp/, /một gói/, /một thứ/, /đồng ý/]) assert.match(e.message, m);
    await rejects(submitRegistration(form({ phone: "012345678" })), /^Số điện thoại gồm 10 chữ số, bắt đầu bằng 0$/);
  });

  test("Số đang có đăng ký chờ: giữ bản đầu, không báo lỗi cho khách", async () => {
    const r = await send({ fullName: "Bản Đầu" });
    assert.equal(await submitRegistration(form({ phone: r.phone, fullName: "Bản Sau" })), false);
    const all = await db.onlineRegistration.findMany({ where: { phone: r.phone } });
    assert.deepEqual(all.map((x) => x.fullName), ["Bản Đầu"]);
  });

  test("Mật khẩu: tối thiểu 8 ký tự, chỉ lưu bản băm, không đưa ra giao diện; chưa duyệt thì chưa đăng nhập được", async () => {
    await rejects(submitRegistration(form({ password: "1234567" })), /tối thiểu 8/);
    await rejects(submitRegistration(form({ password: "ă".repeat(40) })), /quá dài/);
    const r = await send();
    assert.match(r.passwordHash ?? "", /^\$2/);
    const row = (await staffRegistrations()).find((x) => x.id === r.id)!;
    assert.equal(row.hasPassword, true);
    assert.ok(!("passwordHash" in row));
    assert.equal(await verifyPortalLogin(r.phone!, "matkhau-moi"), null);
  });

  test("Gửi lại cùng số: cùng mật khẩu thì giữ; khác mật khẩu thì bỏ, duyệt cấp mã kích hoạt", async () => {
    const same = await send();
    assert.equal(await submitRegistration(form({ phone: same.phone })), false);
    assert.equal((await approve(same.id)).activation, null);

    const r = await send({ password: "nguoi-la-dat" });
    assert.equal(await submitRegistration(form({ phone: r.phone, password: "chu-so-dat" })), false);
    const a = await approve(r.id);
    assert.ok(a.activation);
    assert.equal(await verifyPortalLogin(a.member.code, "nguoi-la-dat"), null);
    assert.equal(await verifyPortalLogin(a.member.code, "chu-so-dat"), null);
    assert.ok(await activatePortal(a.member.code, a.activation.code, "matkhau-moi"));
  });

  test("Số đã là hội viên: khách nhận kết quả như số mới, lễ tân thấy hồ sơ trùng; duyệt như khách mới bị chặn", async () => {
    const r = await send({ phone: base.member2.phone });
    assert.equal((await staffRegistrations()).find((x) => x.id === r.id)?.existing?.code, base.member2.code);
    const before = await db.member.count();
    await rejects(approve(r.id), /đã có hồ sơ HV0002/);
    assert.equal(await db.member.count(), before);
  });
});

describe("BR-36: lễ tân duyệt", () => {
  test("Duyệt gói thời hạn: có hồ sơ, gói hiệu lực, hết nợ, đăng nhập được bằng mật khẩu đã đặt, check-in được", async () => {
    const r = await send();
    const waiting = await pendingRegistrationCount();
    const a = await approve(r.id);
    assert.equal(await pendingRegistrationCount(), waiting - 1);
    assert.equal(a.member.phone, r.phone);
    assert.equal(a.items[0].sub.status, "ACTIVE");
    assert.equal(await paidAmount(a.items[0].sub.id), a.items[0].sub.finalAmount);
    assert.equal(a.activation, null);
    assert.ok(await verifyPortalLogin(r.phone!, "matkhau-moi"));
    assert.ok(await verifyPortalLogin(a.member.code, "matkhau-moi"));
    assert.equal(await verifyPortalLogin(a.member.code, "sai-mat-khau"), null);
    assert.equal((await db.onlineRegistration.findUniqueOrThrow({ where: { id: r.id } })).passwordHash, null, "đã chuyển sang MemberAccount");
    await checkIn(a.member.code);
    assert.equal(await db.checkIn.count({ where: { memberId: a.member.id } }), 1);
  });

  test("Duyệt gói PT kèm khung giờ: xếp đủ buổi; thiếu HLV thì không tạo gì", async () => {
    const r = await send({ packageIds: [base.pt12.id] });
    const before = await db.member.count();
    await rejects(approve(r.id, { packageIds: [base.pt12.id] }), /huấn luyện viên/);
    assert.equal(await db.member.count(), before);
    assert.equal((await db.onlineRegistration.findUniqueOrThrow({ where: { id: r.id } })).status, "PENDING");
    const ptPattern = { weekdays: [vnParts(addDays(T, 1)).weekday], startTime: "06:00", durationMin: 60 };
    const a = await approve(r.id, { packageIds: [base.pt12.id], trainerId: base.trainer.id, ptPattern });
    assert.equal(await db.ptSession.count({ where: { subscriptionId: a.items[0].sub.id, status: "SCHEDULED" } }), 3);
    assert.match(a.planText ?? "", /Đã xếp 3 buổi/);
  });

  test("Duyệt hai lần, từ chối sau khi duyệt, ngày bắt đầu quá khứ: từ chối", async () => {
    const r = await send();
    await rejects(approve(r.id, { startDate: addDays(T, -1) }), /quá khứ/);
    await approve(r.id);
    await rejects(approve(r.id), /đã được xử lý/);
    await rejects(rejectRegistration(r.id, "Không muốn nữa", "Lễ tân"), /đã được xử lý/);
  });

  test("Từ chối: bắt buộc lý do, xóa dữ liệu cá nhân, số điện thoại gửi lại được", async () => {
    const r = await send({ note: "đau lưng" });
    await rejects(rejectRegistration(r.id, " ", "Lễ tân"), /lý do/);
    assert.ok(r.passwordHash);
    await rejectRegistration(r.id, "Khách đổi ý", "Lễ tân");
    const x = await db.onlineRegistration.findUniqueOrThrow({ where: { id: r.id } });
    assert.deepEqual([x.status, x.fullName, x.phone, x.note, x.passwordHash, x.rejectReason], ["REJECTED", null, null, null, null, "Khách đổi ý"]);
    await send({ phone: r.phone });
  });
});

describe("BR-37: phiếu thu giả định", () => {
  test("Không vào doanh thu, không sinh hoa hồng, báo riêng; BR-30 vẫn khớp", async () => {
    const [d0, p0, m0, f0] = [await dashboardStats(), await periodReport(PERIOD), await revenueByMonth(1), await deferredRevenueReport(PERIOD, 1)];
    const a = await approve((await send()).id);
    const [d1, p1, m1, f1] = [await dashboardStats(), await periodReport(PERIOD), await revenueByMonth(1), await deferredRevenueReport(PERIOD, 1)];
    assert.equal(d1.revenueMonth, d0.revenueMonth);
    assert.equal(d1.assumedMonth - d0.assumedMonth, 600_000);
    assert.equal(d1.totalDebt, d0.totalDebt);
    assert.deepEqual([p1.total, p1.paymentCount, p1.byPackage, p1.byMethod], [p0.total, p0.paymentCount, p0.byPackage, p0.byMethod]);
    assert.deepEqual([p1.assumed.total - p0.assumed.total, p1.assumed.count - p0.assumed.count], [600_000, 1]);
    assert.equal(m1[0].revenue, m0[0].revenue);
    assert.deepEqual([f1.cash, f1.closing, f1.difference], [f0.cash, f0.closing, 0]);
    assert.equal(await db.commission.count({ where: { payment: { subscriptionId: a.items[0].sub.id } } }), 0);
  });

  test("Nhận tiền thật: hủy phiếu giả định, thu lại bằng tiền mặt thì vào doanh thu", async () => {
    const a = await approve((await send()).id);
    const before = await periodReport(PERIOD);
    const p = await db.payment.findFirstOrThrow({ where: { subscriptionId: a.items[0].sub.id } });
    assert.equal(p.method, "ASSUMED");
    await voidPayment(p.id, "Khách nộp tiền thật");
    await createPayment({ subscriptionId: a.items[0].sub.id, amount: 600_000, method: "CASH", paidAt: new Date(), receivedById: null });
    const after = await periodReport(PERIOD);
    assert.deepEqual([after.total - before.total, after.assumed.total - before.assumed.total], [600_000, -600_000]);
    const d = await deferredRevenueReport(PERIOD, 1);
    assert.equal(d.difference, 0);
    assert.ok(d.rows.some((r) => r.id === a.items[0].sub.id));
  });
});

describe("BR-36, BR-38: chọn nhiều gói trong một đăng ký", () => {
  let yoga: { id: number }, kick: { id: number }, gym: { id: number }, gym6: { id: number };
  before(async () => {
    const types = [await db.classType.create({ data: { name: "Yoga" } }), await db.classType.create({ data: { name: "Kickboxing" } })];
    const term = { type: "MEMBERSHIP", durationDays: 30 };
    yoga = await db.package.create({ data: { ...term, code: "GOI11", name: "Yoga 1 tháng", price: 500_000, gymAccess: false, classAccess: String(types[0].id) } });
    kick = await db.package.create({ data: { ...term, code: "GOI12", name: "Kickboxing 1 tháng", price: 600_000, gymAccess: false, classAccess: String(types[1].id) } });
    gym = await db.package.create({ data: { ...term, code: "GOI13", name: "Gói 1 tháng", price: 600_000 } });
    gym6 = await db.package.create({ data: { ...term, code: "GOI14", name: "Gói 6 tháng", durationDays: 180, price: 3_000_000 } });
  });

  test("Tập tự do + Yoga + PT: duyệt lập đủ ba gói, mỗi gói một phiếu giả định, hết nợ, chép quyền của gói", async () => {
    const r = await send({ packageIds: [yoga.id, gym6.id, base.pt12.id, yoga.id] });
    const row = (await staffRegistrations()).find((x) => x.id === r.id)!;
    assert.deepEqual(row.packages.map((x) => x.packageId).sort(), [yoga.id, gym6.id, base.pt12.id].sort());
    const ptPattern = { weekdays: [vnParts(addDays(T, 1)).weekday], startTime: "08:00", durationMin: 60 };
    const a = await approve(r.id, { packageIds: [yoga.id, gym6.id, base.pt12.id], trainerId: base.trainer.id, ptPattern });
    assert.equal(a.items.length, 3);
    assert.match(a.planText ?? "", /Đã xếp 3 buổi/);
    const subs = await db.subscription.findMany({ where: { registrationId: r.id }, include: { payments: true } });
    assert.equal(subs.length, 3);
    for (const s of subs) {
      assert.deepEqual([s.memberId, s.status, s.payments.length, s.payments[0].amount], [a.member.id, "ACTIVE", 1, s.finalAmount]);
      assert.equal(s.trainerId, s.packageType === "PT" ? base.trainer.id : null);
    }
    const y = subs.find((s) => s.packageId === yoga.id)!;
    assert.deepEqual([y.gymAccess, y.classAccess], [false, (await db.package.findUniqueOrThrow({ where: { id: yoga.id } })).classAccess]);
  });

  test("Lễ tân đổi danh sách gói khi duyệt: lập theo gói đã chốt, vẫn lưu gói khách chọn", async () => {
    const r = await send({ packageIds: [gym.id, yoga.id] });
    const a = await approve(r.id, { packageIds: [gym6.id, kick.id] });
    assert.deepEqual(a.items.map((x) => x.sub.packageId).sort(), [gym6.id, kick.id].sort());
    assert.deepEqual((await db.onlineRegistrationPackage.findMany({ where: { registrationId: r.id } })).map((x) => x.packageId).sort(), [gym.id, yoga.id].sort());
  });

  test("Không chọn gói, hai gói tập tự do, hai gói PT, gói đã gồm hết quyền của gói kia: từ chối; duyệt lỗi thì không tạo gì", async () => {
    await rejects(submitRegistration(form({ packageIds: [] })), /ít nhất một gói/);
    await rejects(submitRegistration(form({ packageIds: [gym.id, gym6.id] })), /trùng quyền/);
    await rejects(submitRegistration(form({ packageIds: [base.month.id, yoga.id] })), /trùng quyền/); // gói này gồm mọi lớp
    const pt2 = await db.package.create({ data: { code: "GOI15", name: "PT khác", type: "PT", durationDays: 60, sessions: 5, price: 1_000_000 } });
    await rejects(submitRegistration(form({ packageIds: [base.pt12.id, pt2.id] })), /một gói PT/);
    const r = await send({ packageIds: [gym.id, base.pt12.id] });
    const members = await db.member.count();
    await rejects(approve(r.id, { packageIds: [gym.id, base.pt12.id] }), /huấn luyện viên/); // gói đầu đã lập trong transaction, gói PT lỗi
    assert.equal(await db.member.count(), members);
    assert.equal(await db.subscription.count({ where: { registrationId: r.id } }), 0);
  });
});

describe("BR-36: số điện thoại đã có hồ sơ, duyệt thì thêm gói vào hồ sơ đó", () => {
  let gym6: { id: number }, yoga: { id: number }, seq = 0;
  before(async () => {
    const type = await db.classType.create({ data: { name: "Yoga khách cũ" } });
    gym6 = await db.package.create({ data: { code: "GOI21", name: "Gói 6 tháng", type: "MEMBERSHIP", durationDays: 180, price: 3_000_000 } });
    yoga = await db.package.create({ data: { code: "GOI22", name: "Yoga 1 tháng", type: "MEMBERSHIP", durationDays: 30, price: 500_000, gymAccess: false, classAccess: String(type.id) } });
  });
  /** Hội viên cũ có sẵn gói tập tự do 6 tháng, cổng đang dùng mật khẩu "mat-khau-cu" */
  async function oldMember() {
    const r = await send({ fullName: `Khách Cũ ${++seq}`, packageIds: [gym6.id], password: "mat-khau-cu" });
    const a = await approve(r.id, { packageIds: [gym6.id] });
    return { ...a.member, sub: a.items[0].sub };
  }
  const again = (m: { phone: string }, over: object = {}) => send({ phone: m.phone, fullName: "Tên Khác", password: "mat-khau-nguoi-la", note: "ghi chú mới", ...over });

  test("Duyệt một lần: không thêm hồ sơ, trạng thái đã duyệt; gói cùng quyền nối tiếp, gói khác quyền bắt đầu ngay", async () => {
    const m = await oldMember();
    const r = await again(m, { packageIds: [gym6.id, yoga.id] });
    const seen = (await staffRegistrations()).find((x) => x.id === r.id)!.existing!;
    assert.deepEqual([seen.code, seen.fullName, seen.portal, seen.held.map((h) => h.code)], [m.code, m.fullName, "KEEP", [m.sub.code]]);
    assert.ok(!JSON.stringify(seen).includes("$2"), "bản băm mật khẩu không ra giao diện");
    const members = await db.member.count();
    const a = await approve(r.id, { existingMemberId: m.id, packageIds: [gym6.id, yoga.id] });
    assert.equal(await db.member.count(), members);
    assert.deepEqual([a.member.id, a.portal, a.activation], [m.id, "KEEP", null]);
    const start = new Map(a.items.map((x) => [x.sub.packageId, x.sub]));
    assert.deepEqual(start.get(gym6.id)!.startDate, addDays(m.sub.endDate, 1));
    assert.deepEqual(start.get(gym6.id)!.endDate, addDays(m.sub.endDate, 180));
    assert.deepEqual(start.get(yoga.id)!.startDate, T);
    for (const x of a.items) assert.equal(await paidAmount(x.sub.id), x.sub.finalAmount);
    const reg = await db.onlineRegistration.findUniqueOrThrow({ where: { id: r.id } });
    assert.deepEqual([reg.status, reg.memberId, reg.openPhone, reg.passwordHash, reg.rejectReason], ["APPROVED", m.id, null, null, null]);
    // Lần thứ ba: nối tiếp sau gói vừa nối
    const r3 = await again(m, { packageIds: [gym6.id] });
    const c = await approve(r3.id, { existingMemberId: m.id, packageIds: [gym6.id] });
    assert.deepEqual(c.items[0].sub.startDate, addDays(m.sub.endDate, 181));
  });

  test("Mật khẩu gửi kèm không vào được cổng, mật khẩu cũ vẫn dùng được; họ tên và ghi chú trong hồ sơ giữ nguyên", async () => {
    const m = await oldMember();
    const r = await again(m, { packageIds: [yoga.id] });
    await approve(r.id, { existingMemberId: m.id, packageIds: [yoga.id] });
    assert.equal(await verifyPortalLogin(m.phone, "mat-khau-nguoi-la"), null);
    assert.ok(await verifyPortalLogin(m.phone, "mat-khau-cu"));
    const now = await db.member.findUniqueOrThrow({ where: { id: m.id } });
    assert.deepEqual([now.fullName, now.note], [m.fullName, m.note]);
  });

  test("Hội viên chưa có mật khẩu cổng: cấp mã; cổng đang khóa: vẫn khóa; hồ sơ ngừng hoạt động: mở lại", async () => {
    const m = await db.member.create({ data: { code: "HV0901", fullName: "Lập Tại Quầy", phone: "0966000001", status: "INACTIVE" } });
    const a = await approve((await again(m)).id, { existingMemberId: m.id });
    assert.deepEqual([a.reactivated, a.member.status, a.portal, !!a.activation], [true, "ACTIVE", "CODE", true]);
    assert.equal(await verifyPortalLogin(m.phone, "mat-khau-nguoi-la"), null);

    const k = await oldMember();
    await db.memberAccount.update({ where: { memberId: k.id }, data: { isActive: false } });
    const b = await approve((await again(k, { packageIds: [yoga.id] })).id, { existingMemberId: k.id, packageIds: [yoga.id] });
    assert.deepEqual([b.portal, b.activation], ["LOCKED", null]);
    assert.equal((await db.memberAccount.findUniqueOrThrow({ where: { memberId: k.id } })).isActive, false);
  });

  test("Hồ sơ trùng số khác với hồ sơ lễ tân đã thấy: không duyệt; duyệt hai lần chỉ thêm một lần", async () => {
    const [m, other] = [await oldMember(), await oldMember()];
    const r = await again(m, { packageIds: [yoga.id] });
    await rejects(approve(r.id, { packageIds: [yoga.id] }), /đã có hồ sơ/);
    await rejects(approve(r.id, { existingMemberId: other.id, packageIds: [yoga.id] }), /Tải lại trang/);
    assert.equal(await db.subscription.count({ where: { memberId: m.id } }), 1);
    await approve(r.id, { existingMemberId: m.id, packageIds: [yoga.id] });
    await rejects(approve(r.id, { existingMemberId: m.id, packageIds: [yoga.id] }), /đã được xử lý/);
    assert.equal(await db.subscription.count({ where: { memberId: m.id } }), 2);
    const fresh = await send();
    await rejects(approve(fresh.id, { existingMemberId: m.id }), /vừa thay đổi/);
  });

  test("Ngày nối tiếp: gói cũ gồm mọi lớp thì gói lớp cũng nối tiếp; gói mới thêm quyền, gói PT thì bắt đầu ngay", async () => {
    const { ownedBy, startAfterHeld } = await import("../../src/lib/package-access");
    const held = [{ code: "DK1", packageName: "Cũ", packageType: "MEMBERSHIP", gymAccess: true, classAccess: "ALL", startDate: T, endDate: addDays(T, 9), sessionsLeft: null }];
    const start = (type: string, gymAccess: boolean, classAccess: string, h = held, from = T) => startAfterHeld({ type, gymAccess, classAccess }, from, h).startDate;
    assert.deepEqual(start("MEMBERSHIP", false, "6"), addDays(T, 10));
    assert.deepEqual(start("PT", true, "NONE"), T);
    assert.deepEqual(start("MEMBERSHIP", true, "ALL", [{ ...held[0], classAccess: "NONE" }]), T);
    assert.deepEqual(start("MEMBERSHIP", true, "NONE", held, addDays(T, 20)), addDays(T, 20), "ngày chọn sau khi gói cũ hết hạn thì giữ");

    // Tự bỏ tích: chỉ gói khác loại mà khách đang có sẵn quyền
    const owned = (type: string, gymAccess: boolean, classAccess: string, h = held, from = T) => ownedBy({ type, gymAccess, classAccess }, from, h)?.code ?? null;
    assert.equal(owned("MEMBERSHIP", false, "6"), "DK1", "gói cũ học mọi lớp, chọn thêm Kickboxing");
    assert.equal(owned("MEMBERSHIP", true, "NONE"), null, "gia hạn gói tập tự do");
    assert.equal(owned("MEMBERSHIP", false, "6", [...held, { ...held[0], code: "DK2", gymAccess: false, classAccess: "6" }]), null, "gia hạn gói Kickboxing đang có");
    assert.equal(owned("MEMBERSHIP", false, "6", [{ ...held[0], classAccess: "NONE" }]), null, "gói cũ không gồm lớp");
    assert.equal(owned("MEMBERSHIP", false, "6", held, addDays(T, 20)), null, "gói cũ đã hết hạn vào ngày bắt đầu");
    assert.equal(owned("PT", true, "NONE"), null);
  });
});
