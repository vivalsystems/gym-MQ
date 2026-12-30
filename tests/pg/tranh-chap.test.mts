/**
 * Kiểm thử tranh chấp thật trên PostgreSQL (BR-23, BR-24). Chạy: TEST_PG_URL=postgresql://... npm run test:pg
 *
 * Vì sao cần: SQLite chỉ cho một transaction ghi tại một thời điểm nên test:logic không thể lộ lỗi "kiểm tra rồi ghi".
 * Ở đây mỗi kịch bản bắn N yêu cầu cùng lúc (Promise.all) qua pool nhiều kết nối PostgreSQL, như N lễ tân bấm cùng
 * một giây, rồi khẳng định kết quả cuối cùng vẫn đúng quy tắc nghiệp vụ.
 * Đối chứng: bỏ lockRow trong service (hoặc UNIQUE openDay) thì các test tương ứng phải đỏ.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seedBasics, setupPgDb } from "../unit/helpers.mjs";

const maybeDb = await setupPgDb();
const skip = maybeDb ? false : "Chưa đặt TEST_PG_URL";
const db = maybeDb as NonNullable<typeof maybeDb>;

const N = 8;
const settle = <T,>(fns: (() => Promise<T>)[]) => Promise.allSettled(fns.map((f) => f()));
const ok = <T,>(rs: PromiseSettledResult<T>[]) => rs.filter((r): r is PromiseFulfilledResult<T> => r.status === "fulfilled");

describe("Tranh chấp đồng thời trên PostgreSQL", { skip }, async () => {
  if (!maybeDb) return;
  const { today, addDays } = await import("../../src/lib/dates");
  const { createSubscription, paidAmount } = await import("../../src/lib/services/subscription");
  const { createPayment } = await import("../../src/lib/services/payment");
  const { convertProspect, createProspect } = await import("../../src/lib/services/prospect");
  const { checkIn, checkOut } = await import("../../src/lib/services/checkin");
  const { selfBookClass, bookClass, createPtSession, completePtSession } = await import("../../src/lib/services/schedule");
  const { activatePortal, issueActivationCode } = await import("../../src/lib/services/portal-account");
  const { BusinessError } = await import("../../src/lib/services/errors");
  const { createContact, staffReply } = await import("../../src/lib/services/contact");
  const { acceptRequest, submitRequest } = await import("../../src/lib/services/pt-request");
  const { approveRegistration, submitRegistration } = await import("../../src/lib/services/registration");
  const { substituteTrainer } = await import("../../src/lib/services/day-thay");
  let base: Awaited<ReturnType<typeof seedBasics>>;
  const T = today();

  before(async () => {
    base = await seedBasics(db);
  });
  after(async () => {
    await db.$disconnect();
  });

  let phone = 100;
  async function memberWithSub(packageId = base.month.id, trainerId: number | null = null) {
    const n = phone++;
    const m = await db.member.create({ data: { code: `HV9${n}`, fullName: `HV tranh chấp ${n}`, phone: `0911000${n}` } });
    const s = await createSubscription({
      memberId: m.id, packageId, discount: 0, saleEmployeeId: base.sale.id, trainerId,
      initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(T, -1),
    });
    return { m, s };
  }

  test("BR-08/BR-23: 8 lễ tân check-in cùng một hội viên cùng lúc -> chỉ 1 lượt mở", async () => {
    const { m } = await memberWithSub();
    const rs = await settle(Array.from({ length: N }, () => () => checkIn(m.code)));
    assert.equal(ok(rs).length, 1);
    for (const r of rs) if (r.status === "rejected") assert.ok(r.reason instanceof BusinessError, String(r.reason));
    assert.equal(await db.checkIn.count({ where: { memberId: m.id, checkOutAt: null } }), 1);
    // Check-out rồi check-in lại trong ngày vẫn được (UNIQUE không chặn lượt đã đóng)
    const open = await db.checkIn.findFirstOrThrow({ where: { memberId: m.id, checkOutAt: null } });
    const outs = await settle(Array.from({ length: 3 }, () => () => checkOut(open.id)));
    assert.equal(ok(outs).length, 1, "check-out hai lần chỉ ghi một lần");
    await checkIn(m.code);
    assert.equal(await db.checkIn.count({ where: { memberId: m.id } }), 2);
  });

  test("BR-04/BR-23: 8 lần thu 200.000 đ đồng thời cho công nợ 600.000 đ -> thu đúng 600.000 đ", async () => {
    const { s } = await memberWithSub();
    const rs = await settle(Array.from({ length: N }, () => () =>
      createPayment({ subscriptionId: s.id, amount: 200_000, method: "CASH", paidAt: new Date(), receivedById: null })));
    assert.equal(ok(rs).length, 3);
    assert.equal(await paidAmount(s.id), 600_000);
    assert.equal(await db.commission.count({ where: { payment: { subscriptionId: s.id } } }), 3, "hoa hồng sale khớp số phiếu");
  });

  test("BR-24: gửi lặp cùng khóa 8 lần cùng lúc -> 1 phiếu thu, mọi lần trả về cùng phiếu", async () => {
    const { s } = await memberWithSub();
    const key = randomUUID();
    const rs = await settle(Array.from({ length: N }, () => () =>
      createPayment({ subscriptionId: s.id, amount: 100_000, method: "TRANSFER", paidAt: new Date(), receivedById: null, requestKey: key })));
    const done = ok(rs);
    assert.equal(done.length, N);
    assert.equal(new Set(done.map((r) => r.value.id)).size, 1);
    assert.equal(done.filter((r) => !r.value.replayed).length, 1);
    assert.equal(await paidAmount(s.id), 100_000);
  });

  test("BR-23: 8 phiếu thu của 8 đăng ký khác nhau cùng lúc -> đủ 8 phiếu, mã không trùng", async () => {
    const subs = [];
    for (let i = 0; i < N; i++) subs.push((await memberWithSub()).s);
    const rs = await settle(subs.map((s) => () =>
      createPayment({ subscriptionId: s.id, amount: 50_000, method: "CASH", paidAt: new Date(), receivedById: null })));
    assert.equal(ok(rs).length, N, rs.filter((r) => r.status === "rejected").map((r) => String((r as PromiseRejectedResult).reason)).join("\n"));
    assert.equal(new Set(ok(rs).map((r) => r.value.code)).size, N);
  });

  test("BR-10/BR-23: 8 hội viên tranh 3 chỗ cuối của lớp -> đúng 3 người được đặt", async () => {
    const people = [];
    for (let i = 0; i < N; i++) people.push((await memberWithSub()).m);
    const ct = await db.classType.create({ data: { name: "Yoga tranh chấp" } });
    const start = new Date(addDays(T, 1).getTime() + 9 * 3_600_000);
    const cs = await db.classSession.create({
      data: { classTypeId: ct.id, trainerId: base.trainer.id, room: "P1", startAt: start, endAt: new Date(start.getTime() + 3_600_000), capacity: 3 },
    });
    const rs = await settle(people.map((m) => () => bookClass(cs.id, m.id)));
    assert.equal(ok(rs).length, 3);
    assert.equal(await db.classBooking.count({ where: { sessionId: cs.id, status: "BOOKED" } }), 3);
  });

  test("BR-32/BR-23: một hội viên mở nhiều thẻ, tự đặt 8 lớp chồng giờ cùng lúc -> chỉ 1 lớp", async () => {
    const { m } = await memberWithSub();
    const ct = await db.classType.create({ data: { name: "Tự đặt tranh chấp" } });
    const start = new Date(addDays(T, 3).getTime() + 9 * 3_600_000);
    const ids: number[] = [];
    for (let i = 0; i < N; i++) {
      const st = new Date(start.getTime() + i * 5 * 60_000);
      ids.push((await db.classSession.create({ data: { classTypeId: ct.id, trainerId: base.trainer.id, room: `P${i}`, startAt: st, endAt: new Date(st.getTime() + 3_600_000), capacity: 5 } })).id);
    }
    const rs = await settle(ids.map((id) => () => selfBookClass(id, m.id)));
    assert.equal(ok(rs).length, 1);
    for (const r of rs) if (r.status === "rejected") assert.ok(r.reason instanceof BusinessError, String(r.reason));
    assert.equal(await db.classBooking.count({ where: { memberId: m.id, status: "BOOKED" } }), 1);
  });

  test("BR-28/BR-23: gửi cùng mã kích hoạt 8 lần cùng lúc -> chỉ 1 lần đặt được mật khẩu", async () => {
    const { m } = await memberWithSub();
    const { code } = await issueActivationCode(m.id);
    const rs = await settle(Array.from({ length: N }, (_, i) => () => activatePortal(m.code, code, `mat-khau-${i}`)));
    assert.equal(ok(rs).filter((r) => r.value).length, 1);
  });

  test("BR-11/BR-23: hai người cùng xác nhận một buổi PT -> trừ 1 buổi, 1 hoa hồng", async () => {
    const { s } = await memberWithSub(base.pt12.id, base.trainer.id);
    const pt = await createPtSession({ subscriptionId: s.id, startAt: new Date(addDays(T, 2).getTime() + 14 * 3_600_000), durationMin: 60 });
    const rs = await settle(Array.from({ length: 4 }, () => () => completePtSession(pt.id)));
    assert.equal(ok(rs).length, 1);
    assert.equal((await db.subscription.findUniqueOrThrow({ where: { id: s.id } })).sessionsUsed, 1);
    assert.equal(await db.commission.count({ where: { ptSessionId: pt.id } }), 1);
  });

  test("BR-33/BR-23: 8 lễ tân cùng bán gói PT cùng khung giờ, cùng HLV -> người sau dời ngày, HLV không trùng lịch", async () => {
    const hlv = await db.employee.create({ data: { code: "NV333", fullName: "HLV khung giờ", position: "TRAINER", baseSalary: 1, startDate: T } });
    const ms = await Promise.all(Array.from({ length: N }, (_, i) => db.member.create({ data: { code: `HV33${i}`, fullName: `HV khung ${i}`, phone: `091133300${i}` } })));
    // Khung mỗi ngày một buổi, hạn gói 60 ngày: người sau thấy ngày vướng và dời, nên kiểm bằng "không chồng giờ" thay vì "bị từ chối"
    const rs = await settle(ms.map((m) => () => createSubscription({
      memberId: m.id, packageId: base.pt12.id, discount: 0, saleEmployeeId: null, trainerId: hlv.id, initialPayment: 0, paymentMethod: "CASH",
      receivedById: null, startDate: addDays(T, 1), ptPattern: { weekdays: [0, 1, 2, 3, 4, 5, 6], startTime: "05:00", durationMin: 60 },
    })));
    assert.equal(ok(rs).length, N);
    const at = (await db.ptSession.findMany({ where: { trainerId: hlv.id } })).map((p) => p.startAt.getTime());
    assert.equal(at.length, N * 3);
    assert.equal(new Set(at).size, at.length, "không có hai buổi cùng giờ của một HLV");
  });

  test("BR-34/BR-23: bấm đồng ý yêu cầu 8 lần cùng lúc -> chốt 1 lần; gửi 8 yêu cầu cùng lúc -> 1 yêu cầu mở", async () => {
    const { m, s } = await memberWithSub(base.pt12.id, base.trainer.id);
    const prop = { pattern: { weekdays: [0, 1, 2, 3, 4, 5, 6], startTime: "21:00", durationMin: 60 }, trainerId: base.trainer.id, fromDate: addDays(T, 1) };
    const sent = ok(await settle(Array.from({ length: N }, () => () => submitRequest({ memberId: m.id, subscriptionId: s.id, actorName: "HV", ...prop }))));
    assert.equal(sent.length, 1);
    const rs = await settle(Array.from({ length: N }, () => () => acceptRequest(sent[0].value.id, { side: "STAFF", name: "LT" }, 1)));
    assert.equal(ok(rs).length, 1);
    assert.equal(await db.ptSession.count({ where: { subscriptionId: s.id } }), 3);
  });

  test("BR-39/BR-23: 8 lễ tân cùng trả lời một tin -> chỉ 1 trả lời tới hội viên", async () => {
    const t = await createContact({ memberId: base.member.id, actorName: "HV", kind: "OTHER", body: "Hỏi giờ mở cửa" });
    const rs = await settle(Array.from({ length: N }, () => () => staffReply(t.id, "LT", "05:30 đến 22:00", t.messages[0].id)));
    assert.equal(ok(rs).length, 1);
    assert.equal(await db.contactMessage.count({ where: { threadId: t.id } }), 2);
  });

  test("BR-27/BR-23: 8 buổi chồng giờ của 8 HLV cùng nhờ một HLV dạy thay -> chỉ 1 buổi nhận được", async () => {
    const ct = await db.classType.create({ data: { name: "Dạy thay tranh chấp" } });
    const sub = await db.employee.create({ data: { code: "NV9SUB", fullName: "HLV dạy thay", position: "TRAINER", baseSalary: 1, startDate: T } });
    const start = new Date(addDays(T, 5).getTime() + 7 * 3_600_000);
    const ids: number[] = [];
    for (let i = 0; i < N; i++) {
      const t = await db.employee.create({ data: { code: `NV9T${i}`, fullName: `HLV ${i}`, position: "TRAINER", baseSalary: 1, startDate: T } });
      const st = new Date(start.getTime() + i * 5 * 60_000); // lệch nhau 5 phút: mọi cặp buổi đều chồng giờ
      ids.push((await db.classSession.create({ data: { classTypeId: ct.id, trainerId: t.id, room: `P${i}`, startAt: st, endAt: new Date(st.getTime() + 3_600_000), capacity: 5 } })).id);
    }
    const rs = await settle(ids.map((id) => () => substituteTrainer({ kind: "CLASS", id, newTrainerId: sub.id, reason: "HLV chính nghỉ ốm" })));
    assert.equal(ok(rs).length, 1);
    for (const r of rs) if (r.status === "rejected") assert.ok(r.reason instanceof BusinessError, String(r.reason));
    assert.equal(await db.classSession.count({ where: { trainerId: sub.id } }), 1);
    // CHECK chỉ PostgreSQL: đã ghi HLV ban đầu thì phải có lý do và khác HLV hiện tại
    await assert.rejects(db.classSession.update({ where: { id: ids[0] }, data: { originalTrainerId: sub.id, trainerId: sub.id, substituteReason: "x" } }));
  });

  test("CSDL tự chặn dữ liệu sai dù đi vòng qua tầng nghiệp vụ (CHECK, UNIQUE)", async () => {
    const { m, s } = await memberWithSub();
    await assert.rejects(db.payment.create({ data: { code: "PTX1", subscriptionId: s.id, memberId: m.id, amount: -1, method: "CASH", paidAt: new Date() } }));
    const day = "2099-01-01";
    await db.checkIn.create({ data: { memberId: m.id, subscriptionId: s.id, checkInAt: new Date(), openDay: day } });
    await assert.rejects(db.checkIn.create({ data: { memberId: m.id, subscriptionId: s.id, checkInAt: new Date(), openDay: day } }));
  });

  // Đặt cuối: duyệt sinh mã hội viên kế tiếp, còn memberWithSub đặt mã cố định
  test("BR-36/BR-23: gửi 8 đăng ký cùng số -> 1 đăng ký chờ; 8 lễ tân cùng duyệt -> 1 hội viên, 1 phiếu thu", async () => {
    const phone = "0977000001";
    const form = { fullName: "Khách Tranh Chấp", phone, packageIds: [base.month.id], weekdays: [1], startTime: "18:00", note: null, consent: true, password: "matkhau-moi" };
    const sent = ok(await settle(Array.from({ length: N }, () => () => submitRegistration(form))));
    assert.equal(sent.length, N, "khách nào cũng nhận kết quả bình thường");
    assert.equal(sent.filter((r) => r.value).length, 1);
    const { id } = await db.onlineRegistration.findUniqueOrThrow({ where: { openPhone: phone } });
    const rs = await settle(Array.from({ length: N }, () => () =>
      approveRegistration({ id, packageIds: [base.month.id], startDate: T, trainerId: null, ptPattern: null, staff: { name: "LT", employeeId: null } })));
    assert.equal(ok(rs).length, 1);
    for (const r of rs) if (r.status === "rejected") assert.ok(r.reason instanceof BusinessError, String(r.reason));
    assert.equal(await db.member.count({ where: { phone } }), 1);
    assert.equal(await db.payment.count({ where: { member: { phone }, method: "ASSUMED" } }), 1);
    assert.equal(await db.memberAccount.count({ where: { member: { phone }, passwordHash: { not: null } } }), 1);

    // Cùng số gửi lần nữa: 8 lễ tân cùng bấm thêm gói vào hồ sơ -> thêm đúng một gói, nối tiếp gói cũ
    const m = await db.member.findUniqueOrThrow({ where: { phone } });
    assert.equal(await submitRegistration(form), true);
    const { id: id2 } = await db.onlineRegistration.findUniqueOrThrow({ where: { openPhone: phone } });
    const rs2 = await settle(Array.from({ length: N }, () => () =>
      approveRegistration({ id: id2, existingMemberId: m.id, packageIds: [base.month.id], startDate: T, trainerId: null, ptPattern: null, staff: { name: "LT", employeeId: null } })));
    assert.equal(ok(rs2).length, 1);
    const subs = await db.subscription.findMany({ where: { memberId: m.id }, orderBy: { startDate: "asc" } });
    assert.equal(subs.length, 2);
    assert.ok(subs[1].startDate > subs[0].endDate);
  });

  // Đứng cuối: hội viên lập qua nextCode chiếm mã HV mà memberWithSub ở các ca trên tự đặt
  test("BR-41/BR-23: 8 lễ tân cùng lập gói một khách tiềm năng -> 1 hội viên, 1 đăng ký; 8 sale cùng thêm một số -> 1 khách", async () => {
    const nv = await db.employee.create({ data: { code: "NV941", fullName: "Sale tranh chấp", position: "SALES", baseSalary: 1, startDate: T } });
    const add = () => createProspect({ fullName: "Khách tranh chấp", phone: "0941000001", packageId: null, note: null, ownerId: nv.id, nextCallAt: T, consent: true });
    const added = await settle(Array.from({ length: N }, () => add));
    assert.equal(ok(added).length, 1);
    for (const r of added) if (r.status === "rejected") assert.ok(r.reason instanceof BusinessError, String(r.reason));
    const id = ok(added)[0].value.id;
    const rs = await settle(Array.from({ length: N }, () => () => convertProspect({ prospectId: id, existingMemberId: null, packageId: base.month.id, startDate: T, discount: 0, trainerId: null, initialPayment: 0, paymentMethod: "CASH", receivedById: null })));
    assert.equal(ok(rs).length, 1);
    for (const r of rs) if (r.status === "rejected") assert.ok(r.reason instanceof BusinessError, String(r.reason));
    assert.equal(await db.member.count({ where: { phone: "0941000001" } }), 1);
    assert.equal(await db.subscription.count({ where: { saleEmployeeId: nv.id } }), 1);
    // CHECK chỉ PostgreSQL: khách không mua thì không còn dữ liệu cá nhân
    await assert.rejects(db.prospect.update({ where: { id }, data: { status: "LOST" } }));
  });
});
