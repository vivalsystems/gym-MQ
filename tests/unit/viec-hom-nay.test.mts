/** Màn hình "Việc hôm nay": mỗi vai thấy đúng việc của mình, xử lý xong thì việc biến mất. */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("viec-hom-nay");
const { agenda, todayTasks } = await import("../../src/lib/services/today");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { createPayment } = await import("../../src/lib/services/payment");
const { addDays, addMonthsPeriod, periodOf, today } = await import("../../src/lib/dates");

let b: Awaited<ReturnType<typeof seedBasics>>;
let other: { id: number };
const T = today();
const NOON = new Date(T.getTime() + 12 * 3_600_000);
const task = async (role: Parameters<typeof todayTasks>[0]["role"], key: string, employeeId: number | null = null) =>
  (await todayTasks({ role, employeeId }, NOON)).find((t) => t.key === key);
const sell = (over: object) =>
  createSubscription({ memberId: b.member.id, packageId: b.month.id, startDate: addDays(T, -27), discount: 0, saleEmployeeId: b.sale.id, trainerId: null, initialPayment: 600_000, paymentMethod: "CASH", receivedById: null, ...over });

before(async () => {
  b = await seedBasics(db);
  other = await db.employee.create({ data: { code: "NV003", fullName: "HLV C", position: "TRAINER", baseSalary: 1, startDate: addDays(T, -100) } });
});

test("Gia hạn: có trong danh sách khi sắp hết hạn, biến mất khi đã có gói nối tiếp; Sale chỉ thấy khách mình bán", async () => {
  await sell({});
  const t = await task("RECEPTIONIST", "gia-han");
  assert.equal(t?.count, 1);
  assert.equal(t?.items[0].href, `/subscriptions/new?memberId=${b.member.id}`);
  assert.equal((await task("SALES", "gia-han", b.sale.id))?.count, 1);
  assert.equal((await task("SALES", "gia-han", other.id))?.count, 0);
  await sell({ startDate: addDays(T, 3) });
  assert.equal((await task("RECEPTIONIST", "gia-han"))?.count, 0);
});

test("Công nợ: nợ lâu nhất trước, thu đủ thì hết việc", async () => {
  const s = await sell({ memberId: b.member2.id, startDate: addDays(T, -5), initialPayment: 200_000 });
  const t = await task("ACCOUNTANT", "cong-no");
  assert.equal(t?.count, 1);
  assert.match(t!.title, /400\.000/);
  assert.equal((await task("SALES", "cong-no", other.id))?.count, 0);
  await createPayment({ subscriptionId: s.id, amount: 400_000, method: "CASH", paidAt: new Date(), receivedById: null });
  assert.equal((await task("ACCOUNTANT", "cong-no"))?.count, 0);
});

test("Buổi PT đã qua chưa xác nhận: chỉ HLV của buổi và lễ tân thấy; buổi đang diễn ra chưa tính", async () => {
  const s = await sell({ memberId: b.member2.id, packageId: b.pt12.id, startDate: addDays(T, -5), trainerId: b.trainer.id, initialPayment: 900_000 });
  const at = (h: number) => db.ptSession.create({ data: { subscriptionId: s.id, memberId: b.member2.id, trainerId: b.trainer.id, startAt: new Date(T.getTime() + h * 3_600_000), durationMin: 60 } });
  await at(9);
  await at(11.5);
  await at(15);
  assert.equal((await task("TRAINER", "xac-nhan-pt", b.trainer.id))?.count, 1);
  assert.equal((await task("TRAINER", "xac-nhan-pt", other.id))?.count, 0);
  assert.equal((await task("RECEPTIONIST", "xac-nhan-pt"))?.count, 1);
  assert.equal((await agenda(T, 1, b.trainer.id)).length, 3);
  assert.equal((await agenda(T, 1, other.id)).length, 0);
});

test("Chấm công và bảng lương: kế toán lập, quản lý duyệt", async () => {
  assert.equal((await task("ACCOUNTANT", "cham-cong"))?.count, 3);
  await db.attendance.create({ data: { employeeId: b.sale.id, workDate: T, status: "PRESENT" } });
  assert.equal((await task("ACCOUNTANT", "cham-cong"))?.count, 2);
  const last = addMonthsPeriod(periodOf(T), -1);
  assert.equal((await task("ACCOUNTANT", "lap-luong"))?.count, 1);
  assert.equal((await task("ADMIN", "duyet-luong"))?.count, 0);
  await db.payroll.create({ data: { period: last, standardDays: 26 } });
  await db.payroll.create({ data: { period: periodOf(T), standardDays: 26 } }); // kỳ đang chạy: chưa nhắc duyệt
  assert.equal((await task("ACCOUNTANT", "lap-luong"))?.count, 0);
  assert.deepEqual((await task("ADMIN", "duyet-luong"))?.items.map((i) => i.href), [`/payroll/${last}`]);
});
