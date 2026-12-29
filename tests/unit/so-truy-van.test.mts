/**
 * ADR-009: chống N+1. Số câu truy vấn của các màn danh sách/báo cáo/tính lương không được tăng theo lượng dữ liệu.
 * Cách đo: dùng Prisma Client có bật sự kiện "query" (đếm câu SQL thật gửi xuống CSDL), chạy cùng một hàm
 * trên dữ liệu nhỏ (N) và dữ liệu lớn hơn gấp 3 (3N); hai lần phải cùng số câu truy vấn.
 * Hàm có vòng lặp truy vấn cho từng dòng (N+1) sẽ cho số câu tăng theo N và test đỏ.
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// Tạo CSDL riêng và Prisma Client có đếm truy vấn TRƯỚC khi nạp src/lib/db (db.ts dùng lại client trong globalThis.prisma)
const dir = path.resolve("tests/unit/.db");
mkdirSync(dir, { recursive: true });
const file = path.join(dir, "so-truy-van.db");
rmSync(file, { force: true });
const url = `file:${file}`;
process.env.DATABASE_URL = url;
execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
const { PrismaClient } = await import("../../src/generated/prisma/client");
const { PrismaBetterSqlite3 } = createRequire(import.meta.url)("@prisma/adapter-better-sqlite3");
let queries = 0;
const client = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }), log: [{ emit: "event", level: "query" }] });
(client as unknown as { $on(e: "query", cb: () => void): void }).$on("query", () => { queries++; });
(globalThis as unknown as { prisma: unknown }).prisma = client;

const { seedBasics } = await import("./helpers.mjs");
const { db } = await import("../../src/lib/db");
const { today, addDays, periodOf } = await import("../../src/lib/dates");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { createPayment } = await import("../../src/lib/services/payment");
const { saveAttendance } = await import("../../src/lib/services/attendance");
const { computePayroll } = await import("../../src/lib/services/payroll");
const { affectedSessions } = await import("../../src/lib/services/day-thay");
const { memberClasses } = await import("../../src/lib/services/portal");
const { deferredRevenueReport } = await import("../../src/lib/services/doanh-thu-chua-thuc-hien");
const { debtList, expiringSoon, dashboardStats, revenueByMonth, periodReport } = await import("../../src/lib/services/report");
const { agenda, todayTasks } = await import("../../src/lib/services/today");
const { renewalReport, riskReport } = await import("../../src/lib/services/giu-chan");

let base: Awaited<ReturnType<typeof seedBasics>>;
before(async () => {
  base = await seedBasics(db);
  classTypeId = (await db.classType.create({ data: { name: "Lớp đo truy vấn" } })).id;
});
let classTypeId = 0;

const T = today();
let n = 0;
/** Thêm `k` hội viên, mỗi người một đăng ký còn nợ, một phiếu thu, và `k` nhân viên có chấm công. */
async function grow(k: number) {
  for (let i = 0; i < k; i++) {
    const id = n++;
    const m = await db.member.create({ data: { code: `HV5${String(id).padStart(3, "0")}`, fullName: `HV ${id}`, phone: `0977${String(id).padStart(6, "0")}` } });
    const s = await createSubscription({
      memberId: m.id, packageId: base.month.id, discount: 0, saleEmployeeId: base.sale.id, trainerId: null,
      initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(T, -25),
    });
    await createPayment({ subscriptionId: s.id, amount: 100_000, method: "CASH", paidAt: new Date(), receivedById: null });
    const e = await db.employee.create({
      data: { code: `NV5${String(id).padStart(2, "0")}`, fullName: `NV ${id}`, position: "RECEPTIONIST", baseSalary: 5_000_000, startDate: addDays(T, -100) },
    });
    const d = addDays(T, -1);
    await saveAttendance({ employeeId: e.id, workDate: d, status: "PRESENT", checkIn: new Date(d.getTime() + 8 * 3_600_000), checkOut: new Date(d.getTime() + 17 * 3_600_000), note: null });
    // BR-27: thêm một buổi lớp của HLV chính và một HLV khác có lịch cùng giờ (tiện ích dạy thay)
    const startAt = new Date(addDays(T, 1).getTime() + (6 + id) * 3_600_000);
    const endAt = new Date(startAt.getTime() + 3_600_000);
    const t = await db.employee.create({ data: { code: `NV6${String(id).padStart(2, "0")}`, fullName: `HLV ${id}`, position: "TRAINER", baseSalary: 1, startDate: addDays(T, -100) } });
    await db.classSession.create({ data: { classTypeId, trainerId: base.trainer.id, room: "P1", startAt, endAt, capacity: 5 } });
    await db.classSession.create({ data: { classTypeId, trainerId: t.id, room: "P2", startAt, endAt, capacity: 5 } });
  }
}
async function count(fn: () => Promise<unknown>) {
  queries = 0;
  await fn();
  return queries;
}

describe("ADR-009: số truy vấn không tăng theo lượng dữ liệu (chống N+1)", () => {
  const cases: [string, () => Promise<unknown>][] = [
    ["Danh sách công nợ (debtList)", () => debtList()],
    ["Sắp hết hạn (expiringSoon)", () => expiringSoon()],
    ["Bảng điều khiển (dashboardStats)", () => dashboardStats()],
    ["Việc hôm nay của quản lý (todayTasks)", () => todayTasks({ role: "ADMIN", employeeId: null })],
    ["Việc hôm nay của kế toán (todayTasks)", () => todayTasks({ role: "ACCOUNTANT", employeeId: null })],
    ["Lịch hôm nay (agenda)", () => agenda(T, 2)],
    ["Doanh thu 6 tháng (revenueByMonth)", () => revenueByMonth(6)],
    ["Báo cáo kỳ (periodReport)", () => periodReport(periodOf(T))],
    ["Doanh thu chưa thực hiện (deferredRevenueReport)", () => deferredRevenueReport(periodOf(T))],
    ["Tính bảng lương (computePayroll)", () => computePayroll(periodOf(T))],
    ["Tiện ích dạy thay (affectedSessions)", () => affectedSessions(base.trainer.id, addDays(T, 1), addDays(T, 2))],
    ["Lớp trên cổng hội viên (memberClasses)", () => memberClasses(base.member.id)],
    ["Tỷ lệ gia hạn (renewalReport)", () => renewalReport(6)],
    ["Nguy cơ nghỉ tập (riskReport)", () => riskReport()],
  ];
  const small = new Map<string, number>();

  test("Đo trên dữ liệu nhỏ", async () => {
    await grow(3);
    for (const [name, fn] of cases) small.set(name, await count(fn));
  });

  for (const [name, fn] of cases) {
    test(`${name}: dữ liệu gấp 3 vẫn cùng số câu truy vấn`, async () => {
      if (n < 9) await grow(9 - n);
      const big = await count(fn);
      assert.ok(small.get(name)! > 0, "có đo được truy vấn");
      assert.equal(big, small.get(name), `${name}: ${small.get(name)} câu với 3 bản ghi, ${big} câu với 9 bản ghi`);
    });
  }
});
