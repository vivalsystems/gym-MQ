/**
 * Kiểm thử tầng nghiệp vụ (src/lib/services) theo quy tắc GYM-TK-05.
 * Mỗi test ghi rõ mã quy tắc BR-xx được kiểm tra.
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("nghiep-vu");
const { vnDate, today, addDays, toDateInput } = await import("../../src/lib/dates");
const { createSubscription, paidAmount } = await import("../../src/lib/services/subscription");
const { createPayment, voidPayment } = await import("../../src/lib/services/payment");
const { checkIn } = await import("../../src/lib/services/checkin");
const { bookClass, completePtSession, createClassSession, createPtSession } = await import("../../src/lib/services/schedule");
const { saveAttendance } = await import("../../src/lib/services/attendance");
const { approvePayroll, computePayroll } = await import("../../src/lib/services/payroll");
const { BusinessError } = await import("../../src/lib/services/errors");

let base: Awaited<ReturnType<typeof seedBasics>>;
before(async () => {
  base = await seedBasics(db);
});

const baseSub = () => ({
  memberId: base.member.id, packageId: base.month.id, discount: 0, saleEmployeeId: base.sale.id, trainerId: null,
  initialPayment: 0, paymentMethod: "CASH", receivedById: null,
});
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));

describe("Đăng ký gói và công nợ", () => {
  test("BR-01, BR-03: ngày kết thúc = bắt đầu + thời hạn − 1; thành tiền = giá − giảm giá", async () => {
    const s = await createSubscription({ ...baseSub(), startDate: vnDate(2026, 11, 1), discount: 60_000 });
    assert.equal(toDateInput(s.endDate), "2026-11-30");
    assert.equal(s.finalAmount, 540_000);
  });

  test("BR-03: giảm giá vượt 20% giá niêm yết bị từ chối", async () => {
    await rejects(createSubscription({ ...baseSub(), startDate: vnDate(2026, 11, 1), discount: 120_001 }), /Giảm giá tối đa 20%/);
  });

  test("BR-02: gói PT bắt buộc chọn HLV", async () => {
    await rejects(createSubscription({ ...baseSub(), packageId: base.pt12.id, startDate: vnDate(2026, 11, 1) }), /bắt buộc chọn huấn luyện viên/);
  });

  test("BR-04: thu nhiều lần, công nợ tính động; không thu vượt công nợ", async () => {
    const s = await createSubscription({ ...baseSub(), startDate: vnDate(2026, 11, 1), initialPayment: 200_000 });
    assert.equal(await paidAmount(s.id), 200_000);
    await rejects(createPayment({ subscriptionId: s.id, amount: 400_001, method: "CASH", paidAt: vnDate(2026, 11, 5), receivedById: null }), /vượt công nợ/);
    await createPayment({ subscriptionId: s.id, amount: 400_000, method: "CASH", paidAt: vnDate(2026, 11, 5), receivedById: null });
    assert.equal(s.finalAmount - (await paidAmount(s.id)), 0);
  });
});

describe("Hoa hồng bán gói theo mốc hiệu lực", () => {
  test("BR-12: phiếu thu 30/11 tính 5%, phiếu thu 01/12 tính 6%; kỳ = tháng thu tiền", async () => {
    const s = await createSubscription({ ...baseSub(), startDate: vnDate(2026, 11, 30) });
    const p1 = await createPayment({ subscriptionId: s.id, amount: 300_000, method: "CASH", paidAt: vnDate(2026, 11, 30, 20), receivedById: null });
    const p2 = await createPayment({ subscriptionId: s.id, amount: 300_000, method: "CASH", paidAt: vnDate(2026, 12, 1, 9), receivedById: null });
    const c1 = await db.commission.findFirstOrThrow({ where: { paymentId: p1.id } });
    const c2 = await db.commission.findFirstOrThrow({ where: { paymentId: p2.id } });
    assert.deepEqual([c1.period, c1.rate, c1.amount], ["2026-11", 0.05, 15_000]);
    assert.deepEqual([c2.period, c2.rate, c2.amount], ["2026-12", 0.06, 18_000]);
  });

  test("BR-04a: hủy phiếu thu giữ lại bản ghi VOID, gỡ hoa hồng, công nợ tăng lại", async () => {
    const s = await createSubscription({ ...baseSub(), startDate: vnDate(2026, 10, 1), initialPayment: 600_000 });
    const p = await db.payment.findFirstOrThrow({ where: { subscriptionId: s.id } });
    await rejects(voidPayment(p.id, "abc"), /lý do/);
    await voidPayment(p.id, "Thu nhầm hội viên");
    const after = await db.payment.findUniqueOrThrow({ where: { id: p.id } });
    assert.equal(after.status, "VOID");
    assert.equal(after.voidReason, "Thu nhầm hội viên");
    assert.equal(await db.commission.count({ where: { paymentId: p.id } }), 0);
    assert.equal(await paidAmount(s.id), 0);
  });
});

describe("Check-in", () => {
  test("BR-07, BR-08: không gói thì từ chối; có gói thì vào, cảnh báo nợ; chặn check-in lặp", async () => {
    await rejects(checkIn("HV0002"), /không có gói tập còn hiệu lực/);
    await createSubscription({ ...baseSub(), memberId: base.member2.id, startDate: today(), initialPayment: 100_000 });
    const r = await checkIn("0900000002");
    assert.equal(r.memberCode, "HV0002");
    assert.ok(r.warnings.some((w) => w.startsWith("Còn nợ 500.000")));
    await rejects(checkIn("hv0002"), /chưa check-out/);
  });
});

describe("Lịch lớp và PT", () => {
  test("BR-09: HLV không được có hai buổi chồng giờ", async () => {
    const ct = await db.classType.create({ data: { name: "Yoga" } });
    const start = addDays(today(), 3);
    const s = { classTypeId: ct.id, trainerId: base.trainer.id, room: "A", capacity: 1 };
    await createClassSession({ ...s, startAt: new Date(start.getTime() + 18 * 3600_000), endAt: new Date(start.getTime() + 19 * 3600_000) });
    await rejects(
      createClassSession({ ...s, startAt: new Date(start.getTime() + 18.5 * 3600_000), endAt: new Date(start.getTime() + 19.5 * 3600_000) }),
      /trùng thời gian/,
    );
  });

  test("BR-10: lớp đủ chỗ thì từ chối đặt thêm", async () => {
    const cls = await db.classSession.findFirstOrThrow();
    await createSubscription({ ...baseSub(), startDate: today() });
    await bookClass(cls.id, base.member.id);
    await rejects(bookClass(cls.id, base.member2.id), /đủ chỗ/);
  });

  test("BR-11: hoàn thành buổi PT trừ buổi, hoa hồng = thành tiền ÷ số buổi × 40%, hết buổi thì hết hạn", async () => {
    const sub = await createSubscription({ ...baseSub(), packageId: base.pt12.id, trainerId: base.trainer.id, startDate: vnDate(2026, 12, 1) });
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await createPtSession({ subscriptionId: sub.id, startAt: vnDate(2026, 12, 2 + i, 10), durationMin: 60 })).id);
    await rejects(createPtSession({ subscriptionId: sub.id, startAt: vnDate(2026, 12, 9, 10), durationMin: 60 }), /hết số buổi/);
    for (const id of ids) await completePtSession(id);
    const after = await db.subscription.findUniqueOrThrow({ where: { id: sub.id } });
    assert.equal(after.sessionsUsed, 3);
    assert.equal(after.status, "EXPIRED");
    const c = await db.commission.findMany({ where: { type: "PT", ptSessionId: { in: ids } } });
    assert.equal(c.length, 3);
    assert.ok(c.every((x) => x.baseAmount === 300_000 && x.amount === 120_000));
  });
});

describe("Chấm công và lương", () => {
  test("BR-13: vào 08:15 là muộn 15 phút; vào 08:05 trong 10 phút miễn trừ là đúng giờ", async () => {
    const a = await saveAttendance({ employeeId: base.sale.id, workDate: vnDate(2026, 9, 1), status: "PRESENT", checkIn: vnDate(2026, 9, 1, 8, 15), checkOut: null });
    assert.deepEqual([a.status, a.lateMinutes], ["LATE", 15]);
    const b = await saveAttendance({ employeeId: base.sale.id, workDate: vnDate(2026, 9, 2), status: "PRESENT", checkIn: vnDate(2026, 9, 2, 8, 5), checkOut: null });
    assert.deepEqual([b.status, b.lateMinutes], ["PRESENT", 5]);
  });

  test("BR-14, BR-15: 27 ngày công chặn ở 26; 2 lần muộn còn 200.000 thưởng; có ngày vắng thì thưởng = 0", async () => {
    // Tháng 10/2026: 27 ngày thứ Hai–thứ Bảy. Sale A muộn 2 lần; PT B vắng 1 ngày.
    for (let d = 1; d <= 31; d++) {
      const day = vnDate(2026, 10, d);
      if (new Date(day.getTime() + 7 * 3600_000).getUTCDay() === 0) continue; // Chủ nhật
      const late = d === 5 || d === 6;
      await saveAttendance({ employeeId: base.sale.id, workDate: day, status: "PRESENT", checkIn: vnDate(2026, 10, d, 8, late ? 30 : 0), checkOut: null });
      await saveAttendance({ employeeId: base.trainer.id, workDate: day, status: d === 7 ? "ABSENT" : "PRESENT", checkIn: d === 7 ? null : vnDate(2026, 10, d, 7, 50), checkOut: null });
    }
    await computePayroll("2026-10");
    const items = await db.payrollItem.findMany({ include: { employee: true } });
    const sale = items.find((i) => i.employee.code === "NV001")!;
    const pt = items.find((i) => i.employee.code === "NV002")!;
    assert.equal(sale.workDays, 27);
    assert.equal(sale.salaryByDays, 6_000_000); // không vượt lương cơ bản
    assert.equal(sale.attendanceBonus, 200_000);
    assert.equal(sale.netPay, sale.salaryByDays + sale.allowance + sale.saleCommission + sale.ptCommission + sale.attendanceBonus);
    assert.equal(pt.workDays, 26);
    assert.equal(pt.attendanceBonus, 0);
  });

  test("BR-16, BR-04a: bảng lương đã duyệt thì không tính lại, không hủy phiếu thu thuộc kỳ đó", async () => {
    const s = await createSubscription({ ...baseSub(), startDate: vnDate(2026, 10, 10) });
    const p = await createPayment({ subscriptionId: s.id, amount: 100_000, method: "CASH", paidAt: vnDate(2026, 10, 10, 9), receivedById: null });
    await computePayroll("2026-10");
    await approvePayroll("2026-10");
    await rejects(computePayroll("2026-10"), /đã duyệt/);
    await rejects(voidPayment(p.id, "Hủy sau khi duyệt lương"), /đã duyệt/);
  });
});
