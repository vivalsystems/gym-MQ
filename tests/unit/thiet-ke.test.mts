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
