/**
 * Quy mô dữ liệu lớn (ADR-014): SQLite qua Prisma từ chối câu lệnh có hơn khoảng 1.000 tham số (P2029), nên hàm nào truyền
 * từng id vào `in` hoặc dùng `include`/`select` lồng nhiều cấp trên danh sách dài sẽ lỗi khi dữ liệu lớn lên.
 * Thêm báo cáo hoặc danh sách mới: thêm một dòng vào `cases`.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const N = 1_200; // số hội viên, mỗi người một đăng ký còn hạn và một lượt vào hôm nay
let db: Awaited<ReturnType<typeof setupDb>>;
before(async () => {
  db = await setupDb("quy-mo-lon");
  const { month } = await seedBasics(db);
  const { today, addDays } = await import("../../src/lib/dates");
  const t = today();
  const no = (i: number) => String(i + 1).padStart(6, "0");
  await db.member.createMany({ data: Array.from({ length: N }, (_, i) => ({ code: `HVL${no(i)}`, fullName: `Hội viên ${i}`, phone: `08${no(i)}`, joinedAt: t })) });
  const members = await db.member.findMany({ where: { code: { startsWith: "HVL" } }, select: { id: true }, orderBy: { id: "asc" } });
  await db.subscription.createMany({
    data: members.map((m, i) => ({
      code: `DK${no(i)}`, memberId: m.id, packageId: month.id, packageName: month.name, packageType: month.type,
      durationDays: 30, startDate: addDays(t, -20), endDate: addDays(t, 9), listPrice: 600_000, finalAmount: 600_000, createdAt: t,
    })),
  });
  const subs = await db.subscription.findMany({ select: { id: true, memberId: true }, orderBy: { id: "asc" } });
  // Đăng ký chẵn thu đủ, lẻ thu 100.000 đ: lô nào cũng có cả hai loại
  await db.payment.createMany({ data: subs.map((s, i) => ({ code: `PT${no(i)}`, subscriptionId: s.id, memberId: s.memberId, amount: i % 2 ? 600_000 : 100_000, method: "CASH", paidAt: t })) });
  // Một phần ba hội viên có lượt vào hôm nay, còn lại vắng 21 ngày (nguy cơ cao, BR-29)
  await db.checkIn.createMany({ data: subs.filter((_, i) => i % 3 === 0).map((s) => ({ memberId: s.memberId, subscriptionId: s.id, checkInAt: t, checkOutAt: t })) });
});
after(() => db.$disconnect());

const cases: [string, () => Promise<void>][] = [
  ["BR-04 danh sách công nợ", async () => {
    const list = await (await import("../../src/lib/services/report")).debtList();
    assert.equal(list.length, N / 2);
    assert.ok(list.every((x) => x.paid === 100_000 && x.debt === 500_000));
  }],
  ["Tổng quan", async () => assert.equal((await (await import("../../src/lib/services/report")).dashboardStats()).totalDebt, (N / 2) * 500_000)],
  ["BR-29 nguy cơ nghỉ tập", async () => {
    const r = await (await import("../../src/lib/services/giu-chan")).riskReport();
    assert.equal(r.tracked, N);
    assert.equal(r.high, (N * 2) / 3);
  }],
  ["BR-29 tỷ lệ gia hạn", async () => void (await (await import("../../src/lib/services/giu-chan")).renewalReport())],
  ["BR-30 doanh thu chưa thực hiện", async () => {
    const m = await import("../../src/lib/services/doanh-thu-chua-thuc-hien");
    const r = await m.deferredRevenueReport(m.reportPeriod(undefined));
    assert.equal(r.difference, 0);
    assert.equal(r.rows.length, N);
  }],
  ["Báo cáo tháng", async () => {
    const { periodOf, today } = await import("../../src/lib/dates");
    assert.equal((await (await import("../../src/lib/services/report")).periodReport(periodOf(today()))).paymentCount, N);
  }],
];
for (const [ten, chay] of cases) test(`${N.toLocaleString("vi-VN")} hội viên: ${ten}`, chay);
