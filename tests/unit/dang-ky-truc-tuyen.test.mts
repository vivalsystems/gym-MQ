/** ADR-016: BR-36 đăng ký hội viên trực tuyến, BR-37 phiếu thu giả định. */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("dang-ky-truc-tuyen");
const { today, addDays, vnParts, periodOf } = await import("../../src/lib/dates");
const { approveRegistration, normalizePhone, pendingRegistrationCount, rejectRegistration, staffRegistrations, submitRegistration } = await import("../../src/lib/services/registration");
const { activatePortal } = await import("../../src/lib/services/portal-account");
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
  fullName: "Khách Mới", phone: `0955${String(++n).padStart(6, "0")}`, packageId: base.month.id, weekdays: [1, 3, 5], startTime: "18:00", note: null, consent: true, ...over,
});
async function send(over: object = {}) {
  const f = form(over);
  assert.equal(await submitRegistration(f), true);
  return db.onlineRegistration.findUniqueOrThrow({ where: { openPhone: normalizePhone(f.phone) } });
}
const approve = (id: number, over: object = {}) => approveRegistration({ id, packageId: base.month.id, startDate: T, trainerId: null, ptPattern: null, staff, ...over });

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
    await rejects(submitRegistration(form({ packageId: off.id })), /đang bán/);
  });

  test("Số đang có đăng ký chờ: giữ bản đầu, không báo lỗi cho khách", async () => {
    const r = await send({ fullName: "Bản Đầu" });
    assert.equal(await submitRegistration(form({ phone: r.phone, fullName: "Bản Sau" })), false);
    const all = await db.onlineRegistration.findMany({ where: { phone: r.phone } });
    assert.deepEqual(all.map((x) => x.fullName), ["Bản Đầu"]);
  });

  test("Số đã là hội viên: khách nhận kết quả như số mới, lễ tân thấy hồ sơ trùng, duyệt bị chặn", async () => {
    const r = await send({ phone: base.member2.phone });
    assert.equal((await staffRegistrations()).find((x) => x.id === r.id)?.existing?.code, base.member2.code);
    const before = await db.member.count();
    await rejects(approve(r.id), /đã có hồ sơ HV0002/);
    assert.equal(await db.member.count(), before);
  });
});

describe("BR-36: lễ tân duyệt", () => {
  test("Duyệt gói thời hạn: có hồ sơ, gói hiệu lực, hết nợ, mã kích hoạt dùng được, check-in được", async () => {
    const r = await send();
    const waiting = await pendingRegistrationCount();
    const a = await approve(r.id);
    assert.equal(await pendingRegistrationCount(), waiting - 1);
    assert.equal(a.member.phone, r.phone);
    assert.equal(a.subscription.status, "ACTIVE");
    assert.equal(await paidAmount(a.subscription.id), a.subscription.finalAmount);
    assert.ok(await activatePortal(a.member.code, a.activation.code, "matkhau-moi"));
    await checkIn(a.member.code);
    assert.equal(await db.checkIn.count({ where: { memberId: a.member.id } }), 1);
  });

  test("Duyệt gói PT kèm khung giờ: xếp đủ buổi; thiếu HLV thì không tạo gì", async () => {
    const r = await send({ packageId: base.pt12.id });
    const before = await db.member.count();
    await rejects(approve(r.id, { packageId: base.pt12.id }), /huấn luyện viên/);
    assert.equal(await db.member.count(), before);
    assert.equal((await db.onlineRegistration.findUniqueOrThrow({ where: { id: r.id } })).status, "PENDING");
    const ptPattern = { weekdays: [vnParts(addDays(T, 1)).weekday], startTime: "06:00", durationMin: 60 };
    const a = await approve(r.id, { packageId: base.pt12.id, trainerId: base.trainer.id, ptPattern });
    assert.equal(await db.ptSession.count({ where: { subscriptionId: a.subscription.id, status: "SCHEDULED" } }), 3);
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
    await rejectRegistration(r.id, "Khách đổi ý", "Lễ tân");
    const x = await db.onlineRegistration.findUniqueOrThrow({ where: { id: r.id } });
    assert.deepEqual([x.status, x.fullName, x.phone, x.note, x.rejectReason], ["REJECTED", null, null, null, "Khách đổi ý"]);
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
    assert.equal(await db.commission.count({ where: { payment: { subscriptionId: a.subscription.id } } }), 0);
  });

  test("Nhận tiền thật: hủy phiếu giả định, thu lại bằng tiền mặt thì vào doanh thu", async () => {
    const a = await approve((await send()).id);
    const before = await periodReport(PERIOD);
    const p = await db.payment.findFirstOrThrow({ where: { subscriptionId: a.subscription.id } });
    assert.equal(p.method, "ASSUMED");
    await voidPayment(p.id, "Khách nộp tiền thật");
    await createPayment({ subscriptionId: a.subscription.id, amount: 600_000, method: "CASH", paidAt: new Date(), receivedById: null });
    const after = await periodReport(PERIOD);
    assert.deepEqual([after.total - before.total, after.assumed.total - before.assumed.total], [600_000, -600_000]);
    const d = await deferredRevenueReport(PERIOD, 1);
    assert.equal(d.difference, 0);
    assert.ok(d.rows.some((r) => r.id === a.subscription.id));
  });
});
