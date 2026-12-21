/**
 * Kiểm thử các quy tắc trạng thái, cảnh báo và báo cáo: BR-05, BR-06, BR-17.
 * (Bổ sung theo ma trận truy vết `npm run br:trace`, các quy tắc này trước đây chưa có test.)
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("bao-cao");
const { today, addDays, periodOf, addMonthsPeriod, startOfDay } = await import("../../src/lib/dates");
const { createSubscription, syncSubscriptionStatuses } = await import("../../src/lib/services/subscription");
const { createPayment, voidPayment } = await import("../../src/lib/services/payment");
const { createPtSession, completePtSession } = await import("../../src/lib/services/schedule");
const { expiringSoon, revenueByMonth } = await import("../../src/lib/services/report");

let base: Awaited<ReturnType<typeof seedBasics>>;
before(async () => {
  base = await seedBasics(db);
});
const T = today();
let phone = 200;
async function sub(startDate: Date, packageId = base.month.id, trainerId: number | null = null, createdAt?: Date) {
  const n = phone++;
  const m = await db.member.create({ data: { code: `HV0${n}`, fullName: `HV báo cáo ${n}`, phone: `0900000${n}` } });
  return createSubscription({
    memberId: m.id, packageId, discount: 0, saleEmployeeId: base.sale.id, trainerId,
    initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate, createdAt,
  });
}
const status = async (id: number) => (await db.subscription.findUniqueOrThrow({ where: { id } })).status;

describe("BR-05: trạng thái hiệu lực của đăng ký", () => {
  test("Quá ngày kết thúc -> EXPIRED; còn hạn giữ ACTIVE; đã hủy giữ CANCELLED", async () => {
    const old = await sub(addDays(T, -40)); // gói 30 ngày: hết hạn 11 ngày trước
    const cur = await sub(addDays(T, -5));
    const cancelled = await sub(addDays(T, -40));
    await db.subscription.update({ where: { id: cancelled.id }, data: { status: "CANCELLED" } });
    await syncSubscriptionStatuses();
    assert.equal(await status(old.id), "EXPIRED");
    assert.equal(await status(cur.id), "ACTIVE");
    assert.equal(await status(cancelled.id), "CANCELLED");
  });

  test("Ngày kết thúc đúng hôm nay vẫn ACTIVE (tính cả ngày cuối)", async () => {
    const s = await sub(addDays(T, -29)); // 30 ngày: kết thúc hôm nay
    assert.equal(startOfDay(s.endDate).getTime(), T.getTime());
    await syncSubscriptionStatuses();
    assert.equal(await status(s.id), "ACTIVE");
  });

  test("Gói PT dùng hết buổi -> EXPIRED dù còn hạn", async () => {
    const s = await sub(addDays(T, -1), base.pt12.id, base.trainer.id); // 3 buổi
    for (let i = 0; i < 3; i++) {
      const pt = await createPtSession({ subscriptionId: s.id, startAt: new Date(addDays(T, 1 + i).getTime() + 15 * 3_600_000), durationMin: 60 });
      await completePtSession(pt.id);
    }
    assert.equal(await status(s.id), "EXPIRED");
  });
});

describe("BR-06: sắp hết hạn", () => {
  test("ACTIVE còn ≤ EXPIRY_WARNING_DAYS (7) ngày thì vào danh sách; 8 ngày và đã hết hạn thì không", async () => {
    const d7 = await sub(addDays(T, -22)); // kết thúc T+7
    const d8 = await sub(addDays(T, -21)); // kết thúc T+8
    const d0 = await sub(addDays(T, -29)); // kết thúc hôm nay
    const ids = new Set((await expiringSoon()).map((s) => s.id));
    assert.ok(ids.has(d7.id), "còn 7 ngày");
    assert.ok(ids.has(d0.id), "hết hạn hôm nay");
    assert.ok(!ids.has(d8.id), "còn 8 ngày");
  });
});

describe("BR-17: doanh thu thực thu theo ngày thu tiền", () => {
  test("Doanh thu tính theo paidAt, bỏ phiếu đã hủy; giá trị hợp đồng tính theo ngày lập, hiển thị riêng", async () => {
    const before = await revenueByMonth(3);
    const cur = periodOf(new Date());
    const prev = addMonthsPeriod(cur, -1);
    const lastMonth = addDays(T, -35);
    // Hợp đồng ký tháng trước, thu 200.000 tháng trước và 300.000 tháng này; một phiếu 100.000 tháng này bị hủy
    const s = await sub(lastMonth, base.month.id, null, lastMonth);
    await createPayment({ subscriptionId: s.id, amount: 200_000, method: "CASH", paidAt: lastMonth, receivedById: null });
    await createPayment({ subscriptionId: s.id, amount: 300_000, method: "CASH", paidAt: new Date(), receivedById: null });
    const v = await createPayment({ subscriptionId: s.id, amount: 100_000, method: "CASH", paidAt: new Date(), receivedById: null });
    await voidPayment(v.id, "Thu nhầm số tiền");
    const after = await revenueByMonth(3);
    const delta = (p: string, k: "revenue" | "contract") =>
      after.find((r) => r.period === p)![k] - before.find((r) => r.period === p)![k];
    assert.equal(delta(cur, "revenue"), 300_000, "tháng này chỉ tính phiếu hợp lệ thu trong tháng");
    assert.equal(delta(prev, "revenue"), 200_000, "tháng trước tính phiếu thu tháng trước");
    assert.equal(delta(prev, "contract"), 600_000, "giá trị hợp đồng tính vào tháng ký");
    assert.equal(delta(cur, "contract"), 0);
  });
});
