/**
 * Quy mô dữ liệu lớn (ADR-014): các hàm nhận danh sách id dài không được vượt giới hạn tham số của một câu SQL.
 * SQLite qua Prisma từ chối câu `IN` có hơn khoảng 1.000 giá trị (P2029), nên Tổng quan/Hội viên/Công nợ từng lỗi ở quy mô này.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const SO_DANG_KY = 2_000;
let db: Awaited<ReturnType<typeof setupDb>>;
before(async () => {
  db = await setupDb("quy-mo-lon");
  const { member, month } = await seedBasics(db);
  const { today, addDays } = await import("../../src/lib/dates");
  const t = today();
  await db.subscription.createMany({
    data: Array.from({ length: SO_DANG_KY }, (_, i) => ({
      code: `DK${String(i + 1).padStart(6, "0")}`, memberId: member.id, packageId: month.id, packageName: month.name, packageType: month.type,
      durationDays: 30, startDate: t, endDate: addDays(t, 29), listPrice: 600_000, finalAmount: 600_000,
    })),
  });
  const subs = await db.subscription.findMany({ select: { id: true }, orderBy: { id: "asc" } });
  // Đăng ký chẵn thu đủ, lẻ thu 100.000 đ: lô nào cũng có cả hai loại
  await db.payment.createMany({
    data: subs.map((s, i) => ({ code: `PT${String(i + 1).padStart(6, "0")}`, subscriptionId: s.id, memberId: member.id, amount: i % 2 ? 600_000 : 100_000, method: "CASH", paidAt: t })),
  });
});
after(() => db.$disconnect());

test(`BR-04: công nợ và Tổng quan đúng với ${SO_DANG_KY} đăng ký`, async () => {
  const { debtList, dashboardStats } = await import("../../src/lib/services/report");
  const list = await debtList();
  assert.equal(list.length, SO_DANG_KY / 2);
  assert.ok(list.every((x) => x.paid === 100_000 && x.debt === 500_000));
  assert.equal((await dashboardStats()).totalDebt, (SO_DANG_KY / 2) * 500_000);
});
