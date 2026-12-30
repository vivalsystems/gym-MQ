/** BR-41: khách tiềm năng, từ lúc hỏi giá tới lúc lễ tân lập gói. */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("khach-tiem-nang");
const { convertProspect, createProspect, prospectForSale, recordCall, transferProspect, updateProspect, waitingProspectCount } = await import("../../src/lib/services/prospect");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { todayTasks } = await import("../../src/lib/services/today");
const { addDays, today } = await import("../../src/lib/dates");

let b: Awaited<ReturnType<typeof seedBasics>>;
let sale2: { id: number };
const T = today();
let n = 0;
const add = (over: object = {}) =>
  createProspect({ fullName: " Khách  Hỏi Giá ", phone: `09771000${String(++n).padStart(2, "0")}`, packageId: b.month.id, note: "Tập buổi tối", ownerId: b.sale.id, nextCallAt: T, consent: true, ...over });
const call = (id: number, result: "CALL_BACK" | "NO_ANSWER" | "AGREED" | "LOST", over: object = {}, scope?: object) =>
  recordCall({ id, result, nextCallAt: null, note: null, actorName: "Sale A", ...over }, scope);
const convert = (id: number, over: object = {}) =>
  convertProspect({ prospectId: id, existingMemberId: null, packageId: b.month.id, startDate: T, discount: 0, trainerId: null, initialPayment: 0, paymentMethod: "CASH", receivedById: null, ...over });
const get = (id: number) => db.prospect.findUniqueOrThrow({ where: { id }, include: { calls: true } });
const task = async (role: "SALES" | "RECEPTIONIST" | "ADMIN", key: string, employeeId: number | null) => (await todayTasks({ role, employeeId })).find((t) => t.key === key);

before(async () => {
  b = await seedBasics(db);
  sale2 = await db.employee.create({ data: { code: "NV010", fullName: "Sale C", position: "SALES", baseSalary: 1, startDate: T } });
});

test("BR-41: thêm khách phải đủ tên, số, ngày hẹn, đồng ý; người phụ trách phải làm được việc này", async () => {
  await assert.rejects(add({ fullName: "A" }), /Nhập họ tên/);
  await assert.rejects(add({ phone: "123" }), /10 chữ số/);
  await assert.rejects(add({ consent: false }), /ô đồng ý/);
  await assert.rejects(add({ nextCallAt: null }), /ngày hẹn/);
  await assert.rejects(add({ nextCallAt: addDays(T, -1) }), /quá khứ/);
  await assert.rejects(add({ ownerId: b.trainer.id }), /nhân viên phụ trách/);
  await assert.rejects(add({ ownerId: null }), /nhân viên phụ trách/);
  const p = await add({ phone: "+84 977.200.001" });
  assert.deepEqual([p.fullName, p.phone, p.status], ["Khách Hỏi Giá", "0977200001", "OPEN"]);
});

test("BR-41: một số chỉ một người chăm, báo tên người đang chăm; đóng rồi thì thêm lại được", async () => {
  const p = await add({ phone: "0977200002" });
  await assert.rejects(add({ phone: "0977200002", ownerId: sale2.id }), /Sale A đang phụ trách/);
  const other = await add();
  await assert.rejects(updateProspect(other.id, undefined, { fullName: "Khác", phone: "0977200002", packageId: null, note: null }), /Sale A đang phụ trách/);
  await call(p.id, "LOST", { note: "Nhà xa" });
  await add({ phone: "0977200002", ownerId: sale2.id });
});

test("BR-41: ghi kết quả gọi, đổi trạng thái, đổi ý sau khi đã đồng ý", async () => {
  const p = await add();
  await assert.rejects(call(p.id, "CALL_BACK"), /ngày hẹn/);
  await call(p.id, "NO_ANSWER", { nextCallAt: addDays(T, 1) });
  assert.equal((await get(p.id)).nextCallAt?.getTime(), addDays(T, 1).getTime());
  await call(p.id, "AGREED");
  let q = await get(p.id);
  assert.deepEqual([q.status, q.nextCallAt], ["AGREED", null]);
  await call(p.id, "CALL_BACK", { nextCallAt: addDays(T, 3), note: "Chờ lương" });
  q = await get(p.id);
  assert.deepEqual([q.status, q.calls.length], ["OPEN", 3]);
});

test("BR-41: không mua thì phải có lý do, xóa hết tên, số, ghi chú kể cả trong lịch sử; không ghi tiếp được", async () => {
  const p = await add();
  await call(p.id, "CALL_BACK", { nextCallAt: T, note: "Vợ khách tên Lan cũng muốn tập" });
  await assert.rejects(call(p.id, "LOST"), /lý do/);
  await call(p.id, "LOST", { note: "Giá cao" });
  const q = await get(p.id);
  assert.deepEqual([q.status, q.fullName, q.phone, q.openPhone, q.note, q.lostReason], ["LOST", null, null, null, null, "Giá cao"]);
  assert.ok(q.calls.every((c) => c.note === null));
  await assert.rejects(call(p.id, "AGREED"), /đã được đóng/);
  await assert.rejects(updateProspect(p.id, undefined, { fullName: "Ghi Lại", phone: "0977999999", packageId: null, note: null }), /đã được đóng/);
  await assert.rejects(convert(p.id), /đã được đóng/);
});

test("BR-41, BR-25: Sale không ghi, không sửa được khách của Sale khác", async () => {
  const p = await add();
  const scope = { ownerId: sale2.id } // đúng điều kiện của prospectScope; phần nối với phiên đăng nhập kiểm ở TC46b;
  await assert.rejects(call(p.id, "AGREED", {}, scope), /Không tìm thấy/);
  await assert.rejects(updateProspect(p.id, scope, { fullName: "Đổi Tên", phone: p.phone!, packageId: null, note: null }), /Không tìm thấy/);
  await transferProspect(p.id, sale2.id);
  await call(p.id, "AGREED", {}, scope);
});

test("BR-41, BR-12: lập gói tạo hội viên, hoa hồng về đúng người phụ trách, gửi lặp không tạo thêm", async () => {
  const p = await add();
  await call(p.id, "AGREED");
  const key = randomUUID();
  const r = await convert(p.id, { requestKey: key, initialPayment: 200_000 });
  assert.equal(r.created, true);
  assert.deepEqual([r.member.fullName, r.member.phone, r.sub.saleEmployeeId], [p.fullName, p.phone, b.sale.id]);
  const comm = await db.commission.findMany({ where: { employeeId: b.sale.id, payment: { subscriptionId: r.sub.id } } });
  assert.equal(comm.length, 1);
  assert.equal(comm[0].baseAmount, 200_000);
  const q = await get(p.id);
  assert.deepEqual([q.status, q.openPhone, q.memberId, q.subscriptionId], ["WON", null, r.member.id, r.sub.id]);
  const again = await convert(p.id, { requestKey: key, initialPayment: 200_000 });
  assert.deepEqual([again.replayed, again.sub.id], [true, r.sub.id]);
  await assert.rejects(convert(p.id, { requestKey: randomUUID() }), /đã được đóng/);
});

test("BR-41: số đã có hồ sơ thì lập gói vào hồ sơ đó, lễ tân phải thấy trước; lỗi giữa chừng thì không tạo gì", async () => {
  const p = await add();
  const before = await db.member.count();
  await assert.rejects(convert(p.id, { discount: 500_000 }), /Giảm giá tối đa/);
  assert.equal(await db.member.count(), before);
  assert.equal((await get(p.id)).status, "OPEN");
  const m = await db.member.create({ data: { code: "HV0900", fullName: "Khách Cũ", phone: p.phone!, status: "INACTIVE" } });
  assert.equal((await prospectForSale(p.id))?.existing?.code, "HV0900");
  await assert.rejects(convert(p.id), /đã có hồ sơ HV0900/);
  const r = await convert(p.id, { existingMemberId: m.id });
  assert.deepEqual([r.member.id, r.created, r.reactivated], [m.id, false, true]);
});

test("BR-41: lễ tân bán thẳng cho hội viên cùng số thì khách của đúng người bán tự đóng", async () => {
  const p = await add();
  const m = await db.member.create({ data: { code: "HV0901", fullName: "Mua Thẳng", phone: p.phone! } });
  const sell = (saleEmployeeId: number | null) => createSubscription({ memberId: m.id, packageId: b.month.id, startDate: T, discount: 0, saleEmployeeId, trainerId: null, initialPayment: 0, paymentMethod: "CASH", receivedById: null });
  await sell(sale2.id);
  await sell(null);
  assert.equal((await get(p.id)).status, "OPEN");
  const s = await sell(b.sale.id);
  assert.deepEqual([(await get(p.id)).status, (await get(p.id)).subscriptionId], ["WON", s.id]);
});

test("BR-41: Việc hôm nay và số trên menu", async () => {
  await db.prospectCall.deleteMany();
  await db.prospect.deleteMany();
  const due = await add();
  await add({ nextCallAt: addDays(T, 2) });
  const agreed = await add();
  await call(agreed.id, "AGREED");
  assert.deepEqual((await task("SALES", "goi-khach", b.sale.id))?.items.map((i) => i.href), [`/khach-tiem-nang/${due.id}`]);
  assert.equal((await task("SALES", "goi-khach", sale2.id))?.count, 0);
  assert.equal(await task("SALES", "lap-goi", b.sale.id), undefined);
  for (const role of ["RECEPTIONIST", "ADMIN"] as const) assert.deepEqual((await task(role, "lap-goi", null))?.items.map((i) => i.href), [`/subscriptions/new?prospectId=${agreed.id}`]);
  assert.equal(await waitingProspectCount({ role: "SALES", employeeId: b.sale.id }), 1);
  assert.equal(await waitingProspectCount({ role: "RECEPTIONIST", employeeId: null }), 1);
});
