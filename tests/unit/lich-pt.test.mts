/** ADR-015: BR-33 lịch PT cố định, BR-34 yêu cầu lịch tập, BR-35 vắng không báo trước. */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("lich-pt");
const { today, addDays, vnDate, vnParts, periodOf, toDateInput } = await import("../../src/lib/dates");
const { createSubscription, cancelSubscription } = await import("../../src/lib/services/subscription");
const { cancelPtSession, completePtSession, createPtSession, createClassSession, markPtNoShow, movePtSession } = await import("../../src/lib/services/schedule");
const { scheduleOptions, setFixedSchedule } = await import("../../src/lib/services/pt-schedule");
const { acceptRequest, addNote, closeRequest, counterRequest, memberPtView, submitRequest } = await import("../../src/lib/services/pt-request");
const { createFreeze, endFreeze } = await import("../../src/lib/services/freeze");
const { substituteTrainer } = await import("../../src/lib/services/day-thay");
const { deferredRevenueReport } = await import("../../src/lib/services/doanh-thu-chua-thuc-hien");
const { describePattern, patternError } = await import("../../src/lib/pt-pattern");
const { BusinessError } = await import("../../src/lib/services/errors");

const T = today();
const HOUR = 3_600_000;
const NOW = new Date();
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
/** Khung giờ gồm đúng các thứ của những ngày cách hôm nay `offsets` ngày */
const days = (...offsets: number[]) => offsets.map((d) => vnParts(addDays(T, d)).weekday);
const at = (d: number, hour: number) => new Date(addDays(T, d).getTime() + hour * HOUR);
const pat = (weekdays: number[], hour: number) => ({ weekdays, startTime: `${String(hour).padStart(2, "0")}:00`, durationMin: 60 });

let base: Awaited<ReturnType<typeof seedBasics>>;
let A: { id: number }, B: { id: number }, pt6: { id: number };
let n = 10;
before(async () => {
  base = await seedBasics(db);
  A = base.trainer;
  B = await db.employee.create({ data: { code: "NV101", fullName: "HLV B", position: "TRAINER", baseSalary: 7_000_000, startDate: vnDate(2025, 1, 1) } });
  pt6 = await db.package.create({ data: { code: "GOI06", name: "PT 6 buổi", type: "PT", durationDays: 30, sessions: 6, price: 1_800_000 } });
});
async function sell(opts: { trainerId?: number; ptPattern?: ReturnType<typeof pat>; start?: number } = {}) {
  const id = n++;
  const m = await db.member.create({ data: { code: `HV20${id}`, fullName: `HV PT ${id}`, phone: `09330000${id}` } });
  const s = await createSubscription({
    memberId: m.id, packageId: pt6.id, discount: 0, saleEmployeeId: null, trainerId: opts.trainerId ?? A.id, initialPayment: 0,
    paymentMethod: "CASH", receivedById: null, startDate: addDays(T, opts.start ?? 0), ptPattern: opts.ptPattern ?? null,
  });
  return { m, s };
}
const sessions = (subscriptionId: number, status = "SCHEDULED") => db.ptSession.findMany({ where: { subscriptionId, status }, orderBy: { startAt: "asc" } });
const starts = async (id: number) => (await sessions(id)).map((p) => p.startAt.getTime());
const sub = (id: number) => db.subscription.findUniqueOrThrow({ where: { id } });

describe("BR-33: lịch PT cố định", () => {
  test("Khung giờ: diễn giải tiếng Việt và kiểm tra hợp lệ", () => {
    assert.equal(describePattern({ weekdays: [0, 5, 1, 3], startTime: "18:00", durationMin: 60 }), "Thứ 2, 4, 6 và Chủ nhật lúc 18:00 (60 phút)");
    assert.match(patternError({ weekdays: [], startTime: "18:00", durationMin: 60 }) ?? "", /một thứ/);
    assert.match(patternError({ weekdays: [7], startTime: "18:00", durationMin: 60 }) ?? "", /không hợp lệ/);
    assert.match(patternError({ weekdays: [1], startTime: "25:00", durationMin: 60 }) ?? "", /giờ tập/);
    assert.match(patternError({ weekdays: [1], startTime: "23:30", durationMin: 60 }) ?? "", /trong ngày/);
  });

  test("Bán gói kèm khung giờ: sinh đủ 6 buổi đúng thứ, đúng giờ", async () => {
    const { s } = await sell({ ptPattern: pat(days(1, 3), 6) });
    assert.deepEqual(await starts(s.id), [1, 3, 8, 10, 15, 17].map((d) => at(d, 6).getTime()));
    assert.equal((await sub(s.id)).ptStartTime, "06:00");
  });

  test("Ngày HLV bận bị báo riêng, buổi đó dời sang ngày kế tiếp của khung; HLV rảnh trọn khung được gợi ý trước", async () => {
    const yoga = await db.classType.create({ data: { name: "Yoga" } });
    await createClassSession({ classTypeId: yoga.id, trainerId: A.id, room: "P1", startAt: at(9, 7), endAt: at(9, 8), capacity: 10 });
    const target = { packageId: pt6.id, memberId: null };
    const o = await scheduleOptions({ target, pattern: pat(days(2, 4), 7), fromDate: T, trainerId: A.id });
    assert.deepEqual(o.trainers.map((t) => [t.id, t.blocked.length, t.missing]), [[B.id, 0, 0], [A.id, 1, 0]]);
    assert.ok(o.otherTimes.length > 0 && !o.otherTimes.includes("07:00"));
    const { s } = await sell({ ptPattern: pat(days(2, 4), 7) });
    assert.ok("plan" in s);
    assert.deepEqual(s.plan?.blocked.map((b) => b.at.getTime()), [at(9, 7).getTime()]);
    assert.deepEqual(await starts(s.id), [2, 4, 11, 16, 18, 23].map((d) => at(d, 7).getTime()));
  });

  test("HLV đã kín khung giờ thì không được gợi ý", async () => {
    await sell({ ptPattern: pat([0, 1, 2, 3, 4, 5, 6], 20) });
    const o = await scheduleOptions({ target: { packageId: pt6.id, memberId: null }, pattern: pat(days(1, 2, 3, 4, 5, 6), 20), fromDate: addDays(T, 1) });
    assert.equal(o.trainers[0].id, B.id);
    assert.ok(o.trainers.find((t) => t.id === A.id)!.blocked.length >= 5);
  });

  test("Bán gói mà khung giờ không đủ chỗ trong hạn: từ chối, không tạo đăng ký hay buổi nào", async () => {
    const before = [await db.subscription.count(), await db.ptSession.count()];
    await rejects(sell({ ptPattern: pat(days(1), 5) }), /chỉ xếp được [45]\/6 buổi/);
    assert.deepEqual([await db.subscription.count(), await db.ptSession.count()], before);
  });

  test("Đổi khung giờ giữa khóa: buổi đã tập và buổi sắp diễn ra giữ nguyên, buổi chưa tập sửa tại chỗ, đổi cả HLV", async () => {
    const { s } = await sell({ trainerId: B.id, ptPattern: pat(days(1, 3), 9) });
    const old = await sessions(s.id);
    await completePtSession(old[0].id);
    // "Bây giờ" là 5 giờ trước buổi thứ hai: trong hạn báo nghỉ 12 giờ nên buổi đó không đổi
    const now = new Date(old[1].startAt.getTime() - 5 * HOUR);
    const r = await setFixedSchedule({ subscriptionId: s.id, pattern: pat(days(4, 6), 11), trainerId: A.id, fromDate: now, now });
    assert.deepEqual([r.scheduled, r.missing], [4, 0]);
    const cur = await sessions(s.id);
    assert.deepEqual(cur.map((p) => p.id), old.slice(1).map((p) => p.id));
    assert.deepEqual(cur.map((p) => p.startAt.getTime()), [at(3, 9), at(4, 11), at(6, 11), at(11, 11), at(13, 11)].map(Number));
    assert.deepEqual(cur.map((p) => p.trainerId), [B.id, A.id, A.id, A.id, A.id]);
    assert.equal((await sessions(s.id, "DONE"))[0].startAt.getTime(), old[0].startAt.getTime());
  });

  test("Gần hết hạn: xếp được bao nhiêu báo bấy nhiêu; buổi ngày cuối hạn vẫn hợp lệ (BR-01)", async () => {
    const { s } = await sell({ trainerId: B.id, start: -25 }); // hết hạn sau 4 ngày
    const r = await setFixedSchedule({ subscriptionId: s.id, pattern: pat([0, 1, 2, 3, 4, 5, 6], 13), trainerId: B.id, fromDate: addDays(T, 1) });
    assert.deepEqual([r.scheduled, r.missing], [4, 2]);
    assert.equal(r.lastAt?.getTime(), at(4, 13).getTime());
  });

  test("Bảo lưu gói có lịch cố định: buổi trong kỳ tự dời; kết thúc sớm thì kéo lại; không mất buổi", async () => {
    const { s } = await sell({ trainerId: B.id, ptPattern: pat(days(2, 5), 15) });
    const f = await createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 4), days: 7, reason: "Đi công tác", createdById: null });
    assert.deepEqual(await starts(s.id), [2, 12, 16, 19, 23, 26].map((d) => at(d, 15).getTime()));
    await endFreeze(f.id);
    assert.deepEqual(await starts(s.id), [2, 5, 9, 12, 16, 19].map((d) => at(d, 15).getTime()));
  });

  test("Buổi đang nhờ dạy thay giữ nguyên người dạy thay khi lịch được xếp lại cùng giờ", async () => {
    const { s } = await sell({ trainerId: B.id, ptPattern: pat(days(2, 5), 16) });
    const first = (await sessions(s.id))[0];
    await substituteTrainer({ kind: "PT", id: first.id, newTrainerId: A.id, reason: "B nghỉ ốm" });
    await setFixedSchedule({ subscriptionId: s.id, pattern: pat(days(2, 5), 16), trainerId: B.id, fromDate: addDays(T, 1) });
    const row = await db.ptSession.findUniqueOrThrow({ where: { id: first.id } });
    assert.deepEqual([row.trainerId, row.originalTrainerId, row.startAt.getTime()], [A.id, B.id, first.startAt.getTime()]);
  });

  test("Dời một buổi: không trùng HLV, không ở quá khứ, đúng đăng ký", async () => {
    const { s } = await sell({ trainerId: B.id, ptPattern: pat(days(2, 5), 17) });
    const [p1, p2] = await sessions(s.id);
    await rejects(movePtSession(p1.id, new Date(p2.startAt.getTime() + 30 * 60_000), s.id), /trùng thời gian/);
    await rejects(movePtSession(p1.id, at(-1, 17), s.id), /tương lai/);
    await rejects(movePtSession(p1.id, at(3, 17), s.id + 999), /không thuộc/);
    await movePtSession(p1.id, new Date(p1.startAt.getTime() + 30 * 60_000), s.id); // chồng chính nó thì được
  });

  test("Hủy đăng ký: buổi chưa tập trả lại giờ cho HLV", async () => {
    const { s } = await sell({ trainerId: B.id, ptPattern: pat(days(2, 5), 18) });
    await cancelSubscription(s.id);
    assert.equal((await sessions(s.id)).length, 0);
    assert.equal((await sessions(s.id, "CANCELLED")).length, 6);
  });
});

describe("BR-35: vắng buổi PT", () => {
  test("Báo nghỉ đúng 12 giờ trước: không trừ, có buổi bù cuối lịch; trễ hơn: từ chối; buổi người khác: không thấy", async () => {
    const { m, s } = await sell({ trainerId: B.id, ptPattern: pat(days(2, 5), 10) });
    const other = await sell();
    const p = (await sessions(s.id))[0];
    const limit = p.startAt.getTime() - 12 * HOUR;
    await rejects(cancelPtSession(p.id, "MEMBER", { memberId: m.id, now: new Date(limit + 60_000) }), /quá hạn báo nghỉ/);
    await rejects(cancelPtSession(p.id, "MEMBER", { memberId: other.m.id }), /Không tìm thấy/);
    const r = await cancelPtSession(p.id, "MEMBER", { memberId: m.id, now: new Date(limit) });
    assert.equal(r.makeupAt?.getTime(), at(23, 10).getTime());
    assert.deepEqual(await starts(s.id), [5, 9, 12, 16, 19, 23].map((d) => at(d, 10).getTime()));
    assert.equal((await sub(s.id)).sessionsUsed, 0);
    await setFixedSchedule({ subscriptionId: s.id, pattern: pat(days(2, 5), 10), trainerId: B.id, fromDate: addDays(T, 1) });
    assert.ok(!(await starts(s.id)).includes(p.startAt.getTime()), "xếp lại lịch không đưa buổi về ngày đã báo nghỉ");
  });

  test("Vắng không báo: trừ 1 buổi, HLV đủ hoa hồng, tính vào doanh thu đã thực hiện; chưa tới giờ thì không ghi được", async () => {
    const { s } = await sell({ trainerId: B.id, start: -2 });
    const p = await createPtSession({ subscriptionId: s.id, startAt: at(-1, 8), durationMin: 60 });
    const future = await createPtSession({ subscriptionId: s.id, startAt: at(2, 21), durationMin: 60 });
    await rejects(markPtNoShow(future.id), /Chưa đến giờ/);
    const period = periodOf(NOW);
    const earned = async () => (await deferredRevenueReport(period, 1)).closing;
    const before = await earned();
    assert.equal((await markPtNoShow(p.id)).charged, true);
    assert.equal((await sub(s.id)).sessionsUsed, 1);
    assert.equal((await db.commission.findUniqueOrThrow({ where: { ptSessionId: p.id } })).amount, 120_000); // 300.000 × 40%
    assert.equal((await earned()).receivable - before.receivable, 300_000); // đã dùng 1 buổi, chưa thu tiền
    await rejects(markPtNoShow(p.id), /đã được xử lý/);
  });

  test("Theo tham số tại ngày tập: nửa hoa hồng; tắt trừ buổi thì gói giữ nguyên", async () => {
    const { s } = await sell({ trainerId: B.id, start: -9 });
    const mk = (d: number) => createPtSession({ subscriptionId: s.id, startAt: at(d, 12), durationMin: 60 });
    const [p1, p2] = [await mk(-8), await mk(-6)];
    const set = (key: string, value: string, d: number) => db.setting.create({ data: { key, value, description: key, effectiveFrom: addDays(T, d) } });
    const s1 = await set("PT_NO_SHOW_COMMISSION_SHARE", "0.5", -8);
    const s2 = await set("PT_NO_SHOW_CHARGE", "0", -7);
    await markPtNoShow(p1.id);
    assert.equal((await db.commission.findUniqueOrThrow({ where: { ptSessionId: p1.id } })).amount, 60_000);
    assert.equal((await markPtNoShow(p2.id)).charged, false);
    assert.equal((await sub(s.id)).sessionsUsed, 1);
    assert.equal(await db.commission.count({ where: { ptSessionId: p2.id } }), 0);
    await db.setting.deleteMany({ where: { id: { in: [s1.id, s2.id] } } });
  });

  test("Buổi ngày cuối hạn xác nhận hôm sau khi gói đã hết hạn vẫn tính", async () => {
    const { s } = await sell({ trainerId: B.id, start: -30 }); // hết hạn hôm qua
    const p = await db.ptSession.create({ data: { subscriptionId: s.id, memberId: s.memberId, trainerId: B.id, startAt: at(-1, 18) } });
    await db.subscription.update({ where: { id: s.id }, data: { status: "EXPIRED" } });
    await completePtSession(p.id);
    const row = await sub(s.id);
    assert.deepEqual([row.sessionsUsed, row.status], [1, "EXPIRED"]);
  });
});

describe("BR-34: yêu cầu lịch tập", () => {
  const staff = { side: "STAFF" as const, name: "Trần Thị Lan" };
  const member = (m: { fullName: string }) => ({ side: "MEMBER" as const, name: m.fullName });

  test("Thương lượng đủ vòng: gửi, đề nghị giờ khác, gửi lại, đồng ý thì sinh buổi; lưu đủ các lượt", async () => {
    const { m, s } = await sell();
    const own = { memberId: m.id };
    const p = (hour: number, trainerId = B.id) => ({ pattern: pat(days(1, 4), hour), trainerId, fromDate: addDays(T, 1) });
    const r = await submitRequest({ ...own, subscriptionId: s.id, actorName: m.fullName, note: "Thứ 6 có thể trễ 15 phút", ...p(5) });
    await rejects(submitRequest({ ...own, subscriptionId: s.id, actorName: m.fullName, ...p(6) }), /đang có một yêu cầu/);
    await rejects(acceptRequest(r.id, member(m), 1, null, own), /bên kia/); // không tự đồng ý phương án của mình
    await counterRequest(r.id, staff, 1, p(19), "19:00 được không ạ?");
    await addNote(r.id, member(m), "Để em xem lại", own);
    await counterRequest(r.id, member(m), 2, p(14), null, own);
    assert.equal(await db.ptSession.count({ where: { subscriptionId: s.id } }), 0, "chưa chốt thì chưa có buổi");
    await rejects(acceptRequest(r.id, staff, 2), /vừa thay đổi/); // đang xem phương án cũ
    const done = await acceptRequest(r.id, staff, 3);
    assert.equal(done.scheduled, 6);
    assert.deepEqual((await starts(s.id)).slice(0, 2), [at(1, 14).getTime(), at(4, 14).getTime()]);
    assert.equal((await sub(s.id)).trainerId, B.id);
    const row = await db.ptScheduleRequest.findUniqueOrThrow({ where: { id: r.id }, include: { turns: { orderBy: { id: "asc" } } } });
    assert.deepEqual([row.status, row.openSubscriptionId], ["ACCEPTED", null]);
    assert.deepEqual(row.turns.map((t) => `${t.side} ${t.action}`), ["MEMBER PROPOSE", "STAFF PROPOSE", "MEMBER NOTE", "MEMBER PROPOSE", "STAFF ACCEPT"]);
    await rejects(addNote(r.id, staff, "muộn"), /đã đóng/);
  });

  test("Hội viên khác không đọc, không thao tác được yêu cầu, không gửi được cho gói của người khác", async () => {
    const a = await sell({ trainerId: B.id }), b = await sell();
    const prop = { pattern: pat(days(1, 2), 21), trainerId: B.id, fromDate: addDays(T, 1) };
    await rejects(submitRequest({ memberId: b.m.id, subscriptionId: a.s.id, actorName: "B", ...prop }), /Không tìm thấy gói PT/);
    const r = await submitRequest({ memberId: a.m.id, subscriptionId: a.s.id, actorName: "A", ...prop });
    await counterRequest(r.id, staff, 1, prop);
    const own = { memberId: b.m.id };
    await rejects(acceptRequest(r.id, member(b.m), 2, null, own), /Không tìm thấy/);
    await rejects(counterRequest(r.id, member(b.m), 2, prop, null, own), /Không tìm thấy/);
    await rejects(closeRequest(r.id, member(b.m), null, own), /Không tìm thấy/);
    await rejects(addNote(r.id, member(b.m), "x", own), /Không tìm thấy/);
    assert.ok(!JSON.stringify(await memberPtView(b.m.id)).includes(a.m.fullName));
  });

  test("Từ chối phải có lý do; rút rồi gửi lại được; hủy gói thì yêu cầu đóng theo", async () => {
    const { m, s } = await sell();
    const send = () => submitRequest({ memberId: m.id, subscriptionId: s.id, actorName: m.fullName, pattern: pat(days(1), 12), trainerId: A.id, fromDate: addDays(T, 1) });
    const r1 = await send();
    await rejects(closeRequest(r1.id, staff), /lý do/);
    await closeRequest(r1.id, staff, "HLV A nghỉ phép");
    const r2 = await send();
    await closeRequest(r2.id, member(m), null, { memberId: m.id });
    const r3 = await send();
    await cancelSubscription(s.id);
    const st = await db.ptScheduleRequest.findMany({ where: { subscriptionId: s.id }, orderBy: { id: "asc" } });
    assert.deepEqual(st.map((x) => x.status), ["REJECTED", "WITHDRAWN", "CLOSED"]);
    assert.equal(st[2].id, r3.id);
    await rejects(submitRequest({ memberId: m.id, subscriptionId: s.id, actorName: "x", pattern: pat(days(1), 12), trainerId: A.id, fromDate: T }), /không còn hiệu lực/);
    assert.ok(toDateInput(st[0].fromDate) > toDateInput(T));
  });
});
