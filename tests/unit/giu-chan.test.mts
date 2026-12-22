/** Kiểm thử BR-29: tỷ lệ gia hạn và phân loại nguy cơ nghỉ tập (ADR-012). */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("giu-chan");
const { addDays, vnDate } = await import("../../src/lib/dates");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { classifyRisk, renewalReport, riskReport } = await import("../../src/lib/services/giu-chan");

let base: Awaited<ReturnType<typeof seedBasics>>;
before(async () => { base = await seedBasics(db); });

// Mốc "hôm nay" cố định, truyền vào báo cáo để kết quả không phụ thuộc ngày chạy
const T = vnDate(2026, 12, 20);
let n = 300;
async function member() {
  const id = n++;
  return db.member.create({ data: { code: `HV0${id}`, fullName: `HV giữ chân ${id}`, phone: `0900000${id}` } });
}
/** Gói 30 ngày kết thúc đúng ngày `end`. */
const subEnding = (memberId: number, end: Date) =>
  createSubscription({ memberId, packageId: base.month.id, discount: 0, saleEmployeeId: null, trainerId: null, initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(end, -29) });
const visit = (memberId: number, subscriptionId: number, ago: number) =>
  db.checkIn.create({ data: { memberId, subscriptionId, checkInAt: new Date(addDays(T, -ago).getTime() + 18 * 3_600_000), checkOutAt: new Date(addDays(T, -ago).getTime() + 19 * 3_600_000) } });
const monthRow = async (period: string, t = T) => (await renewalReport(6, t)).monthly.find((m) => m.period === period)!;

describe("BR-29: tỷ lệ gia hạn", () => {
  test("Nối tiếp trong 15 ngày chờ là gia hạn (kể cả mua sớm); ngày thứ 16 hoặc không mua là không gia hạn; gói đã hủy không tính", async () => {
    const end = vnDate(2026, 10, 10);
    const next = async (startOffset: number) => {
      const m = await member();
      await subEnding(m.id, end);
      return subEnding(m.id, addDays(end, startOffset + 29));
    };
    await next(-5); // mua sớm
    await next(15); // đúng ngày cuối của thời gian chờ
    await next(16); // quá thời gian chờ
    await db.subscription.update({ where: { id: (await next(1)).id }, data: { status: "CANCELLED" } });
    await subEnding((await member()).id, end);
    const r = await monthRow("2026-10");
    assert.deepEqual([r.due, r.renewed, r.lost, r.pending, r.closed], [5, 2, 3, 0, true]);
    assert.equal(r.rate, 2 / 5);
  });

  test("Hai gói hết hạn cùng tháng: hội viên chỉ tính một lần, theo gói muộn nhất", async () => {
    const m = await member();
    await subEnding(m.id, vnDate(2026, 8, 1));
    await subEnding(m.id, vnDate(2026, 8, 31));
    const r = await monthRow("2026-08");
    assert.deepEqual([r.due, r.renewed, r.lost], [1, 0, 1]);
  });

  test("Gói PT không tính vào tỷ lệ gia hạn", async () => {
    const m = await member();
    await createSubscription({ memberId: m.id, packageId: base.pt12.id, discount: 0, saleEmployeeId: null, trainerId: base.trainer.id, initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: vnDate(2026, 7, 5) });
    assert.equal((await monthRow("2026-09")).due, 0);
  });

  test("Còn trong thời gian chờ: Đang chờ, tháng là tạm tính; hết ngày chờ cuối thì chuyển Không gia hạn", async () => {
    const m = await member();
    await subEnding(m.id, vnDate(2026, 5, 31)); // hạn chờ 15/06/2026; tháng riêng, không lẫn gói của ca khác
    const wait = await monthRow("2026-05", vnDate(2026, 6, 15));
    assert.deepEqual([wait.pending, wait.lost, wait.closed], [1, 0, false]);
    const done = await monthRow("2026-05", vnDate(2026, 6, 16));
    assert.deepEqual([done.pending, done.lost, done.closed], [0, 1, true]);
  });

  test("Đổi RENEWAL_GRACE_DAYS từ 01/12 không làm đổi số liệu tháng 10", async () => {
    const old = await monthRow("2026-10");
    const s = await db.setting.create({ data: { key: "RENEWAL_GRACE_DAYS", value: "30", description: "thử", effectiveFrom: vnDate(2026, 12, 1) } });
    assert.deepEqual(await monthRow("2026-10"), old);
    await db.setting.delete({ where: { id: s.id } });
  });
});

describe("BR-29: phân loại nguy cơ", () => {
  const p = { absentMedium: 7, absentHigh: 14, recentDays: 14, baselineDays: 42, dropRate: 0.5 };
  /** Có mặt vào các ngày cách hôm nay `at` ngày, trong `len` ngày được quyền tập. */
  const days = (len: number, at: number[]) => Array.from({ length: len }, (_, i) => at.includes(i));

  test("Biên số ngày nghỉ: 6 không, 7 trung bình, 13 trung bình, 14 cao", () => {
    const level = (k: number) => classifyRisk(days(20, [k]), p).level; // lịch sử ngắn: chỉ xét số ngày nghỉ
    assert.deepEqual([6, 7, 13, 14].map(level), ["NONE", "MEDIUM", "MEDIUM", "HIGH"]);
  });

  test("Tần suất giảm đúng 50% là trung bình; giảm ít hơn thì không; lịch sử ngắn không so tần suất", () => {
    const base2 = [14, 21, 28, 35, 42, 49].flatMap((d) => [d, d + 3]); // nền 2 buổi/tuần
    assert.equal(classifyRisk(days(56, [1, 6, ...base2]), p).level, "MEDIUM", "1 so với 2 buổi/tuần: giảm đúng 50%");
    assert.equal(classifyRisk(days(56, [1, 4, 6, ...base2]), p).level, "NONE", "1,5 so với 2 buổi/tuần");
    const fresh = classifyRisk(days(20, [1, 15, 16, 17, 18]), p);
    assert.equal(fresh.baselinePerWeek, null);
    assert.equal(fresh.level, "NONE");
  });

  test("Báo cáo: xếp mức, bỏ qua người mới và người đang bảo lưu, không tính ngày bảo lưu là nghỉ", async () => {
    const mk = async () => { const m = await member(); return { m, s: await subEnding(m.id, addDays(T, 5)) }; }; // bắt đầu T-24
    const freeze = (subscriptionId: number, a: number, b: number) =>
      db.subscriptionFreeze.create({ data: { subscriptionId, fromDate: addDays(T, a), toDate: addDays(T, b), days: b - a + 1, reason: "đi công tác" } });
    const high = await mk(); await visit(high.m.id, high.s.id, 14);
    const med = await mk(); await visit(med.m.id, med.s.id, 7);
    const good = await mk(); await visit(good.m.id, good.s.id, 1);
    const fresh = await member(); await subEnding(fresh.id, addDays(T, 26)); // mới 4 ngày, chưa tập
    const back = await mk(); await visit(back.m.id, back.s.id, 14); await freeze(back.s.id, -13, -4); // nghỉ 14 ngày, 10 ngày là bảo lưu
    const frozen = await mk(); await freeze(frozen.s.id, -13, 2);
    const pt = await mk(); await visit(pt.m.id, pt.s.id, 14); // không check-in nhưng có buổi PT hôm kia
    await db.ptSession.create({ data: { subscriptionId: pt.s.id, memberId: pt.m.id, trainerId: base.trainer.id, startAt: addDays(T, -2), status: "DONE" } });

    const r = await riskReport(T);
    const level = new Map(r.rows.map((x) => [x.id, x.level]));
    assert.equal(level.get(high.m.id), "HIGH");
    assert.equal(level.get(med.m.id), "MEDIUM");
    for (const [name, id] of [["tập đều", good.m.id], ["mới", fresh.id], ["vừa hết bảo lưu", back.m.id], ["đang bảo lưu", frozen.m.id], ["có buổi PT", pt.m.id]] as const)
      assert.equal(level.has(id), false, name);
    assert.equal(r.tracked, 6, "không theo dõi người đang bảo lưu");
    assert.equal(r.rows[0].id, high.m.id, "nguy cơ cao đứng đầu");
  });

  test("Ngưỡng đọc từ bảng tham số: hạ RISK_ABSENT_DAYS_HIGH xuống 7 thì người nghỉ 7 ngày thành nguy cơ cao", async () => {
    const before = await riskReport(T);
    const s = await db.setting.create({ data: { key: "RISK_ABSENT_DAYS_HIGH", value: "7", description: "thử", effectiveFrom: vnDate(2026, 12, 1) } });
    const after = await riskReport(T);
    await db.setting.delete({ where: { id: s.id } });
    assert.deepEqual([before.high, before.medium, after.high, after.medium], [1, 1, 2, 0]);
  });
});
