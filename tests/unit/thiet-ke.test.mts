/**
 * Kiểm thử các quyết định thiết kế ADR-001..003 ở mức một luồng (SQLite):
 * idempotency khi thu tiền và đăng ký (BR-24), check-out có điều kiện và UNIQUE lượt mở (BR-23).
 * Tranh chấp nhiều luồng thật: tests/pg/tranh-chap.test.mts (PostgreSQL).
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("thiet-ke");
const { today, addDays } = await import("../../src/lib/dates");
const { createSubscription, paidAmount } = await import("../../src/lib/services/subscription");
const { createPayment } = await import("../../src/lib/services/payment");
const { checkIn, checkOut } = await import("../../src/lib/services/checkin");
const { BusinessError } = await import("../../src/lib/services/errors");
const { loginBlocked } = await import("../../src/lib/services/login-guard");
const { setBookingStatus } = await import("../../src/lib/services/schedule");

let base: Awaited<ReturnType<typeof seedBasics>>;
before(async () => {
  base = await seedBasics(db);
});
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
const T = today();
const input = (requestKey?: string, memberId = base.member.id) => ({
  memberId, packageId: base.month.id, discount: 0, saleEmployeeId: base.sale.id, trainerId: null,
  initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(T, -1), requestKey,
});

describe("BR-24: khóa chống gửi lặp", () => {
  test("Gửi lại form thu tiền cùng khóa: không lập phiếu thứ hai, không sinh hoa hồng hai lần", async () => {
    const s = await createSubscription(input());
    const key = randomUUID();
    const p1 = await createPayment({ subscriptionId: s.id, amount: 200_000, method: "CASH", paidAt: new Date(), receivedById: null, requestKey: key });
    const p2 = await createPayment({ subscriptionId: s.id, amount: 200_000, method: "CASH", paidAt: new Date(), receivedById: null, requestKey: key });
    assert.equal(p2.id, p1.id);
    assert.equal(p2.replayed, true);
    assert.equal(await paidAmount(s.id), 200_000);
    assert.equal(await db.commission.count({ where: { payment: { subscriptionId: s.id } } }), 1);
  });

  test("Cùng khóa nhưng khác số tiền: báo lỗi, không ghi", async () => {
    const s = await createSubscription(input());
    const key = randomUUID();
    await createPayment({ subscriptionId: s.id, amount: 100_000, method: "CASH", paidAt: new Date(), receivedById: null, requestKey: key });
    await rejects(createPayment({ subscriptionId: s.id, amount: 150_000, method: "CASH", paidAt: new Date(), receivedById: null, requestKey: key }), /Khóa gửi/);
    assert.equal(await paidAmount(s.id), 100_000);
  });

  test("Gửi lại form đăng ký gói cùng khóa: chỉ một đăng ký", async () => {
    const key = randomUUID();
    const a = await createSubscription(input(key, base.member2.id));
    const b = await createSubscription(input(key, base.member2.id));
    assert.equal(b.id, a.id);
    assert.equal(await db.subscription.count({ where: { requestKey: key } }), 1);
  });
});

describe("BR-23: check-in/check-out", () => {
  test("Check-out hai lần: lần hai báo lỗi, giữ nguyên giờ ra; check-in lại trong ngày được", async () => {
    const m = await db.member.create({ data: { code: "HV0101", fullName: "HV check-out", phone: "0900000101" } });
    await createSubscription(input(undefined, m.id));
    const r = await checkIn(m.code);
    const ci = await db.checkIn.findUniqueOrThrow({ where: { id: r.checkInId } });
    assert.ok(ci.openDay, "lượt đang mở có openDay");
    await checkOut(r.checkInId);
    const out1 = await db.checkIn.findUniqueOrThrow({ where: { id: r.checkInId } });
    assert.equal(out1.openDay, null);
    await rejects(checkOut(r.checkInId), /đã check-out/);
    assert.equal((await db.checkIn.findUniqueOrThrow({ where: { id: r.checkInId } })).checkOutAt?.getTime(), out1.checkOutAt?.getTime());
    await checkIn(m.code);
    assert.equal(await db.checkIn.count({ where: { memberId: m.id } }), 2);
  });

  test("CSDL từ chối hai lượt mở cùng ngày dù ghi thẳng, không qua tầng nghiệp vụ", async () => {
    const m = await db.member.findUniqueOrThrow({ where: { code: "HV0101" } });
    const open = await db.checkIn.findFirstOrThrow({ where: { memberId: m.id, checkOutAt: null } });
    await assert.rejects(db.checkIn.create({ data: { memberId: m.id, subscriptionId: open.subscriptionId, checkInAt: new Date(), openDay: open.openDay } }));
  });
});

describe("BR-26: chống dò mật khẩu", () => {
  const fail = (username: string, ip: string, minutesAgo = 1) =>
    db.auditLog.create({ data: { at: new Date(Date.now() - minutesAgo * 60_000), username: "hệ thống", action: "LOGIN_FAIL", entity: "User", entityId: username, summary: "sai", ip } });

  test("Sai 5 lần cùng tài khoản cùng IP thì khóa; IP khác vẫn đăng nhập được (không bị khóa tài khoản từ xa)", async () => {
    for (let i = 0; i < 4; i++) await fail("letan", "10.0.0.1");
    assert.equal((await loginBlocked("letan", "10.0.0.1")).blocked, false);
    await fail("letan", "10.0.0.1");
    assert.equal((await loginBlocked("letan", "10.0.0.1")).blocked, true);
    assert.equal((await loginBlocked("letan", "10.0.0.2")).blocked, false);
  });

  test("Lần sai cũ hơn LOGIN_LOCK_MINUTES (15 phút) không tính; đăng nhập đúng thì đếm lại từ đầu", async () => {
    for (let i = 0; i < 5; i++) await fail("ketoan", "10.0.0.3", 20);
    assert.equal((await loginBlocked("ketoan", "10.0.0.3")).blocked, false);
    for (let i = 0; i < 4; i++) await fail("admin", "10.0.0.4", 5);
    await db.auditLog.create({ data: { at: new Date(Date.now() - 3 * 60_000), username: "admin", action: "LOGIN", entity: "User", entityId: "admin", summary: "ok", ip: "10.0.0.4" } });
    await fail("admin", "10.0.0.4", 1);
    assert.equal((await loginBlocked("admin", "10.0.0.4")).blocked, false, "chỉ 1 lần sai sau lần đúng");
  });

  test("Một IP thử nhiều tài khoản: đủ LOGIN_MAX_FAILS_PER_IP (20) lần thì khóa IP", async () => {
    for (let i = 0; i < 20; i++) await fail(`nv${i}`, "10.0.0.9");
    assert.equal((await loginBlocked("nv_moi", "10.0.0.9")).blocked, true);
  });
});

describe("ADR-006: tham số Server Action không tin trình duyệt", () => {
  test("Đổi trạng thái đặt chỗ phải đúng buổi lớp đã kiểm quyền", async () => {
    const ct = await db.classType.create({ data: { name: "Yoga ADR-006" } });
    const start = new Date(addDays(T, 2).getTime() + 8 * 3_600_000);
    const mk = () => db.classSession.create({ data: { classTypeId: ct.id, trainerId: base.trainer.id, room: "P", startAt: start, endAt: new Date(start.getTime() + 3_600_000), capacity: 5 } });
    const a = await mk();
    const b = await mk();
    const bk = await db.classBooking.create({ data: { sessionId: b.id, memberId: base.member.id } });
    await rejects(setBookingStatus(bk.id, "ATTENDED", a.id), /không thuộc buổi lớp/);
    await setBookingStatus(bk.id, "ATTENDED", b.id);
  });
});

describe("ADR-008: khóa ngoại kép và bản chụp gói", () => {
  test("CSDL từ chối phiếu thu, check-in, buổi PT ghi cho hội viên khác hội viên của đăng ký", async () => {
    const s = await createSubscription(input(undefined, base.member.id));
    const other = base.member2.id;
    await assert.rejects(db.payment.create({ data: { code: "PTFK01", subscriptionId: s.id, memberId: other, amount: 1000, method: "CASH", paidAt: new Date() } }));
    await assert.rejects(db.checkIn.create({ data: { subscriptionId: s.id, memberId: other, checkInAt: new Date() } }));
    await assert.rejects(db.ptSession.create({ data: { subscriptionId: s.id, memberId: other, trainerId: base.trainer.id, startAt: new Date() } }));
    await db.payment.create({ data: { code: "PTFK02", subscriptionId: s.id, memberId: base.member.id, amount: 1000, method: "CASH", paidAt: new Date() } });
  });

  test("Đổi tên, loại, số ngày của gói sau khi bán: đăng ký đã ký giữ nguyên thông tin lúc bán", async () => {
    const pkg = await db.package.create({ data: { code: "GOI90", name: "Gói thử 30 ngày", type: "MEMBERSHIP", durationDays: 30, price: 500_000 } });
    const s = await createSubscription({ ...input(undefined, base.member.id), packageId: pkg.id });
    await db.package.update({ where: { id: pkg.id }, data: { name: "Gói thử (đổi tên)", durationDays: 45, price: 700_000 } });
    const after = await db.subscription.findUniqueOrThrow({ where: { id: s.id } });
    assert.equal(after.packageName, "Gói thử 30 ngày");
    assert.equal(after.durationDays, 30);
    assert.equal(after.packageType, "MEMBERSHIP");
    assert.equal(after.listPrice, 500_000);
  });
});
