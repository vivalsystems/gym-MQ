/** BR-30, ADR-013: phân bổ tiền gói theo thời gian/số buổi sử dụng, báo cáo doanh thu chưa thực hiện. */
import { before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("doanh-thu-chua-thuc-hien");
const { today, addDays, addMonthsPeriod, periodOf, periodRange, vnDate } = await import("../../src/lib/dates");
const { createSubscription, cancelSubscription } = await import("../../src/lib/services/subscription");
const { createPayment, voidPayment } = await import("../../src/lib/services/payment");
const { createPtSession, completePtSession } = await import("../../src/lib/services/schedule");
const { createFreeze, endFreeze } = await import("../../src/lib/services/freeze");
const { periodReport } = await import("../../src/lib/services/report");
const { closingDate, deferredRevenueReport, earnedUntil, reportPeriod, splitBalance } = await import("../../src/lib/services/doanh-thu-chua-thuc-hien");

const T = today();
const CUR = periodOf(T);
const PREV = addMonthsPeriod(CUR, -1);
let base: Awaited<ReturnType<typeof seedBasics>>;
let phone = 100;

before(async () => { base = await seedBasics(db); });
// Mỗi ca bắt đầu từ bảng đăng ký trống để tổng của báo cáo chỉ gồm dữ liệu của ca đó
beforeEach(async () => {
  await db.commission.deleteMany();
  await db.ptSession.deleteMany();
  await db.payment.deleteMany();
  await db.subscriptionFreeze.deleteMany();
  await db.subscription.deleteMany();
});

async function sub(startDate: Date, paid: number, opt: { pt?: boolean; paidAt?: Date } = {}) {
  const n = phone++;
  const m = await db.member.create({ data: { code: `HV7${n}`, fullName: `HV phân bổ ${n}`, phone: `0977000${n}` } });
  return createSubscription({
    memberId: m.id, packageId: opt.pt ? base.pt12.id : base.month.id, discount: 0, saleEmployeeId: null,
    trainerId: opt.pt ? base.trainer.id : null, initialPayment: paid, paymentMethod: "CASH", receivedById: null,
    startDate, createdAt: opt.paidAt ?? startDate,
  });
}
const row = (r: Awaited<ReturnType<typeof deferredRevenueReport>>, id: number) => r.rows.find((x) => x.id === id);

describe("BR-30: công thức phân bổ một đăng ký", () => {
  const gym = { packageType: "MEMBERSHIP", startDate: vnDate(2026, 11, 16), endDate: vnDate(2026, 12, 15), durationDays: 30, sessionsTotal: null, finalAmount: 600_000 };
  const pt = { packageType: "PT", startDate: vnDate(2026, 11, 1), endDate: vnDate(2026, 12, 30), durationDays: 60, sessionsTotal: 3, finalAmount: 1_000_000 };

  test("Gói thời hạn chia theo ngày, tính cả ngày bắt đầu và ngày kết thúc", () => {
    assert.equal(earnedUntil(gym, [], [], vnDate(2026, 11, 15)).earned, 0, "trước ngày bắt đầu");
    assert.equal(earnedUntil(gym, [], [], vnDate(2026, 11, 16)).earned, 20_000, "ngày đầu tiên: 600.000 / 30");
    assert.equal(earnedUntil(gym, [], [], vnDate(2026, 11, 30)).earned, 300_000, "15/30 ngày");
    assert.equal(earnedUntil(gym, [], [], vnDate(2026, 12, 15)).earned, 600_000);
    assert.equal(earnedUntil(gym, [], [], vnDate(2027, 3, 1)).earned, 600_000, "không vượt thành tiền");
  });

  test("Làm tròn trên số lũy kế: tổng các ngày đúng bằng thành tiền dù chia lẻ", () => {
    const odd = { ...gym, finalAmount: 1_000_001 };
    let sum = 0, prev = 0;
    for (let d = 0; d < 30; d++) {
      const e = earnedUntil(odd, [], [], addDays(odd.startDate, d)).earned;
      assert.ok(e >= prev && Number.isInteger(e));
      sum += e - prev;
      prev = e;
    }
    assert.equal(sum, 1_000_001);
  });

  test("Bảo lưu: ngày bảo lưu không phân bổ, ngày kết thúc lùi thì vẫn đủ thành tiền", () => {
    const fr = [{ fromDate: vnDate(2026, 11, 21), toDate: vnDate(2026, 11, 30) }]; // 10 ngày
    const s = { ...gym, endDate: vnDate(2026, 12, 25) };
    assert.equal(earnedUntil(s, [], fr, vnDate(2026, 11, 20)).earned, 100_000, "5 ngày trước bảo lưu");
    assert.equal(earnedUntil(s, [], fr, vnDate(2026, 11, 25)).earned, 100_000, "giữa kỳ bảo lưu: đứng yên");
    assert.equal(earnedUntil(s, [], fr, vnDate(2026, 11, 30)).earned, 100_000);
    assert.equal(earnedUntil(s, [], fr, vnDate(2026, 12, 1)).earned, 120_000, "tập lại: chạy tiếp");
    assert.equal(earnedUntil(s, [], fr, vnDate(2026, 12, 24)).used, 29);
    assert.equal(earnedUntil(s, [], fr, vnDate(2026, 12, 25)).earned, 600_000);
  });

  test("Gói PT chia theo buổi đã tập, không theo ngày; hết hạn thì ghi nhận nốt buổi không dùng", () => {
    const done = [new Date(vnDate(2026, 11, 5).getTime() + 18 * 3_600_000)];
    assert.equal(earnedUntil(pt, done, [], vnDate(2026, 11, 4)).earned, 0);
    assert.equal(earnedUntil(pt, done, [], vnDate(2026, 11, 5)).earned, 333_333, "buổi tối vẫn thuộc ngày chốt");
    assert.equal(earnedUntil(pt, done, [], vnDate(2026, 12, 29)).earned, 333_333, "nhiều ngày trôi qua không làm tăng");
    const end = earnedUntil(pt, done, [], vnDate(2026, 12, 30));
    assert.deepEqual([end.used, end.earned, end.lapsed], [1, 1_000_000, 666_667]);
  });

  test("Chỉ tiền đã thu mới là chưa thực hiện; dùng vượt số đã trả là khoản phải thu", () => {
    assert.deepEqual(splitBalance(300_000, 100_000), { deferred: 200_000, receivable: 0 });
    assert.deepEqual(splitBalance(100_000, 300_000), { deferred: 0, receivable: 200_000 });
    assert.deepEqual(splitBalance(300_000, 300_000), { deferred: 0, receivable: 0 });
  });
});

describe("BR-30: báo cáo kỳ", () => {
  test("Gói vắt qua hai tháng: thu tháng trước, doanh thu chia cho cả hai tháng, đối chiếu khớp BR-17", async () => {
    const start = addDays(periodRange(PREV).lastDay, -9); // 10 ngày thuộc tháng trước
    const s = await sub(start, 600_000);
    const prev = await deferredRevenueReport(PREV);
    assert.equal(prev.cash, 600_000);
    assert.equal(prev.cash, (await periodReport(PREV)).total, "tiền thu đúng số BR-17");
    assert.equal(prev.earned, 200_000);
    assert.equal(prev.closing.deferred, 400_000);
    assert.equal(row(prev, s.id)?.used, 10);
    const cur = await deferredRevenueReport(CUR);
    const days = Math.min(20, Math.round((T.getTime() - periodRange(CUR).from.getTime()) / 86_400_000) + 1);
    assert.equal(cur.opening.deferred, 400_000, "đầu kỳ này = cuối kỳ trước");
    assert.equal(cur.cash, 0);
    assert.equal(cur.earned, days * 20_000);
    assert.equal(cur.closing.deferred, 400_000 - days * 20_000);
    assert.equal(prev.difference, 0);
    assert.equal(cur.difference, 0);
  });

  test("Gói còn công nợ: dùng nửa gói mới trả một phần thì có khoản phải thu, trả đủ thì chuyển thành chưa thực hiện", async () => {
    const s = await sub(addDays(T, -14), 100_000); // đã dùng 15/30 ngày = 300.000
    let r = await deferredRevenueReport(CUR);
    assert.deepEqual([r.closing.deferred, r.closing.receivable], [0, 200_000]);
    await createPayment({ subscriptionId: s.id, amount: 500_000, method: "CASH", paidAt: new Date(), receivedById: null });
    r = await deferredRevenueReport(CUR);
    assert.deepEqual([r.closing.deferred, r.closing.receivable], [300_000, 0]);
    assert.equal(r.difference, 0);
  });

  test("Hủy phiếu thu: bỏ khỏi số đã thu ở mọi kỳ, doanh thu thực hiện không đổi", async () => {
    const s = await sub(addDays(T, -14), 600_000);
    const before = await deferredRevenueReport(CUR);
    const p = await db.payment.findFirstOrThrow({ where: { subscriptionId: s.id } });
    await voidPayment(p.id, "Thu nhầm hội viên");
    const after = await deferredRevenueReport(CUR);
    assert.equal(before.closing.deferred, 300_000);
    assert.deepEqual([after.closing.deferred, after.closing.receivable], [0, 300_000]);
    assert.equal(after.earned, before.earned);
    assert.equal(after.difference, 0);
  });

  test("Đăng ký đã hủy không có trong báo cáo", async () => {
    const s = await sub(addDays(T, -5), 0);
    assert.ok(row(await deferredRevenueReport(CUR), s.id));
    await cancelSubscription(s.id);
    const r = await deferredRevenueReport(CUR);
    assert.deepEqual([r.rows.length, r.earned, r.difference], [0, 0, 0]);
  });

  test("Mua trước, chưa đến ngày bắt đầu: toàn bộ tiền là chưa thực hiện", async () => {
    await sub(addDays(T, 5), 600_000, { paidAt: new Date() });
    const r = await deferredRevenueReport(CUR);
    assert.deepEqual([r.cash, r.earned, r.closing.deferred], [600_000, 0, 600_000]);
  });

  test("Bảo lưu qua nghiệp vụ thật: ngày bảo lưu hôm nay không phân bổ, hủy bảo lưu thì phân bổ lại", async () => {
    const s = await sub(addDays(T, -9), 600_000);
    assert.equal(row(await deferredRevenueReport(CUR), s.id)?.earned, 200_000, "10 ngày gồm hôm nay");
    const f = await createFreeze({ subscriptionId: s.id, fromDate: T, days: 10, reason: "Đi công tác", createdById: null });
    assert.equal(row(await deferredRevenueReport(CUR), s.id)?.earned, 180_000, "hôm nay bảo lưu");
    await endFreeze(f.id);
    assert.equal(row(await deferredRevenueReport(CUR), s.id)?.earned, 200_000);
  });

  test("Gói PT qua nghiệp vụ thật: xác nhận một buổi thì thực hiện 1/3; buổi chưa xác nhận không tính", async () => {
    const s = await sub(addDays(T, -3), 900_000, { pt: true });
    const p1 = await createPtSession({ subscriptionId: s.id, startAt: addDays(T, -2), durationMin: 60 });
    await createPtSession({ subscriptionId: s.id, startAt: addDays(T, -1), durationMin: 60 });
    assert.equal((await deferredRevenueReport(CUR)).closing.deferred, 900_000);
    await completePtSession(p1.id);
    const r = await deferredRevenueReport(CUR);
    assert.deepEqual([row(r, s.id)?.used, r.closing.deferred], [1, 600_000]);
  });

  test("Gói PT hết hạn còn buổi: số dư về 0, phần buổi không dùng tách riêng", async () => {
    await sub(addDays(T, -59), 900_000, { pt: true }); // 60 ngày: kết thúc hôm nay
    const r = await deferredRevenueReport(CUR);
    assert.deepEqual([r.closing.deferred, r.earned, r.lapsed, r.difference], [0, 900_000, 900_000, 0]);
  });

  test("12 tháng nối tiếp: cuối tháng trước là đầu tháng sau, tổng thực hiện không vượt giá trị hợp đồng", async () => {
    for (const d of [-200, -100, -40, -10]) await sub(addDays(T, d), 600_000);
    const r = await deferredRevenueReport(CUR);
    r.byMonth.slice(1).forEach((m, i) => {
      const p = r.byMonth[i];
      assert.equal(p.deferred - p.receivable + m.cash - m.earned, m.deferred - m.receivable, m.period);
    });
    const earned = r.byMonth.reduce((a, m) => a + m.earned, 0);
    assert.equal(earned, 3 * 600_000 + 11 * 20_000, "ba gói đã hết hạn, một gói dùng 11 ngày");
  });

  test("Kỳ tương lai hoặc sai định dạng quay về tháng hiện tại; tháng hiện tại chốt đến hôm nay", () => {
    for (const v of [addMonthsPeriod(CUR, 1), "2026-13", "abc", undefined, ["2026-01"]]) assert.equal(reportPeriod(v), CUR);
    assert.equal(reportPeriod(PREV), PREV);
    assert.equal(closingDate(PREV).getTime(), periodRange(PREV).lastDay.getTime());
    assert.ok(closingDate(CUR) <= T);
  });
});
