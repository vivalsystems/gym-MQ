/** ADR-019, BR-40: hội viên đánh giá buổi tập và người dạy. */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("danh-gia");
const { addDays, periodOf, startOfDay, vnDate } = await import("../../src/lib/dates");
const { BusinessError } = await import("../../src/lib/services/errors");
const { feedbackReport, ratableSessions, submitFeedback, trainerFeedback } = await import("../../src/lib/services/feedback");

const NOW = vnDate(2026, 12, 20, 12);
const HOUR = 3_600_000;
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
let base: Awaited<ReturnType<typeof seedBasics>>;
let yoga = 0;
let ptSub = 0;

/** Buổi lớp lúc 8 giờ của ngày cách NOW `d` ngày, kèm lượt đặt của hội viên. */
async function booking(d: number, status = "ATTENDED", memberId = base.member.id, trainerId = base.trainer.id) {
  const startAt = new Date(addDays(startOfDay(NOW), d).getTime() + 8 * HOUR);
  const s = await db.classSession.create({ data: { classTypeId: yoga, trainerId, room: "P1", startAt, endAt: new Date(startAt.getTime() + HOUR), capacity: 9 } });
  return (await db.classBooking.create({ data: { sessionId: s.id, memberId, status } })).id;
}
const pt = async (d: number, status = "DONE") =>
  (await db.ptSession.create({ data: { subscriptionId: ptSub, memberId: base.member.id, trainerId: base.trainer.id, startAt: new Date(addDays(startOfDay(NOW), d).getTime() + 9 * HOUR), status } })).id;
const send = (kind: "CLASS" | "PT", id: number, over: Partial<Parameters<typeof submitFeedback>[0]> = {}) =>
  submitFeedback({ memberId: base.member.id, kind, id, sessionRating: 4, trainerRating: 5, comment: null, now: NOW, ...over });

before(async () => {
  base = await seedBasics(db);
  for (const [key, value] of [["FEEDBACK_WINDOW_DAYS", "7"], ["FEEDBACK_MIN_MEMBERS", "3"]]) {
    await db.setting.deleteMany({ where: { key } });
    await db.setting.create({ data: { key, value, description: key, effectiveFrom: vnDate(2026, 1, 1) } });
  }
  yoga = (await db.classType.create({ data: { name: "Yoga" } })).id;
  const p = base.pt12;
  ptSub = (await db.subscription.create({
    data: { code: "DK1", memberId: base.member.id, packageId: p.id, packageName: p.name, packageType: "PT", durationDays: 60, startDate: vnDate(2026, 12, 1), endDate: vnDate(2027, 1, 30), sessionsTotal: 3, listPrice: 900_000, finalAmount: 900_000, trainerId: base.trainer.id },
  })).id;
});

describe("BR-40: gửi đánh giá", () => {
  test("Chỉ đánh giá buổi đã tập: vắng, chưa điểm danh, chưa diễn ra, PT chưa xác nhận đều bị từ chối", async () => {
    await rejects(send("CLASS", await booking(-1, "NO_SHOW")), /đã tập xong/);
    await rejects(send("CLASS", await booking(-1, "BOOKED")), /đã tập xong/);
    await rejects(send("CLASS", await booking(1)), /đã tập xong/);
    await rejects(send("PT", await pt(-1, "SCHEDULED")), /đã hoàn thành/);
    assert.equal((await ratableSessions(base.member.id, NOW)).length, 0);
  });

  test("Không đánh giá được buổi của người khác", async () => {
    await rejects(send("CLASS", await booking(-1, "ATTENDED", base.member2.id)), /Không tìm thấy/);
    await rejects(send("PT", await pt(-2), { memberId: base.member2.id }), /Không tìm thấy/);
  });

  test("Hạn 7 ngày: buổi cách đúng 7 ngày còn gửi được, 8 ngày thì không", async () => {
    const [d7, d8] = [await booking(-7), await booking(-8)];
    const ids = (await ratableSessions(base.member.id, NOW)).filter((s) => s.kind === "CLASS").map((s) => s.id);
    assert.ok(ids.includes(d7) && !ids.includes(d8));
    await send("CLASS", d7);
    await rejects(send("CLASS", d8), /quá hạn/);
  });

  test("Gửi lại là sửa phiếu cũ; ghi đúng người thực dạy", async () => {
    const id = await pt(-3);
    await send("PT", id, { comment: "  Tốt  " });
    await send("PT", id, { trainerRating: 2, comment: " " });
    const all = await db.feedback.findMany({ where: { ptSessionId: id } });
    assert.equal(all.length, 1);
    assert.deepEqual([all[0].sessionRating, all[0].trainerRating, all[0].comment, all[0].trainerId], [4, 2, null, base.trainer.id]);
  });

  test("Điểm ngoài 1–5 bị từ chối, CSDL cũng chặn; nhận xét quá 500 ký tự bị từ chối", async () => {
    const id = await booking(-2);
    for (const r of [0, 6, 4.5, NaN]) await rejects(send("CLASS", id, { trainerRating: r }), /1 đến 5/);
    await rejects(send("CLASS", id, { comment: "a".repeat(501) }), /500/);
    const row = { memberId: base.member.id, trainerId: base.trainer.id, sessionAt: NOW, sessionRating: 5, trainerRating: 5 };
    await assert.rejects(db.feedback.create({ data: { ...row, bookingId: id, trainerRating: 6 } }));
    await assert.rejects(db.feedback.create({ data: row }), "phải gắn với một buổi");
  });
});

describe("BR-40: xem kết quả", () => {
  test("Quản lý: gộp đúng theo người dạy, theo lớp, theo tháng của buổi tập; điểm danh sửa thành Vắng thì không tính", async () => {
    await db.feedback.deleteMany();
    const hlv2 = await db.employee.create({ data: { code: "NV009", fullName: "PT C", position: "TRAINER", baseSalary: 1, startDate: vnDate(2025, 1, 1) } });
    await send("CLASS", await booking(-1), { sessionRating: 5, trainerRating: 4 });
    await send("CLASS", await booking(-1, "ATTENDED", base.member.id, hlv2.id), { sessionRating: 2, trainerRating: 3, comment: "Đông" });
    await send("PT", await pt(-1), { sessionRating: 4, trainerRating: 5 });
    const sai = await booking(-2);
    await send("CLASS", sai, { sessionRating: 1, trainerRating: 1 });
    await db.classBooking.update({ where: { id: sai }, data: { status: "NO_SHOW" } });

    const r = await feedbackReport(periodOf(NOW));
    assert.deepEqual([r.total.count, r.total.low, r.total.trainer], [3, 1, 4]);
    assert.deepEqual(r.byTrainer.map((x) => [x.name, x.trainer, x.count, x.low]), [["PT C", 3, 1, 0], ["PT B", 4.5, 2, 0]]);
    assert.deepEqual(r.byClass.map((x) => [x.name, x.session, x.count, x.low]), [["Lớp Yoga", 3.5, 2, 1], ["Buổi PT", 4, 1, 0]]);
    assert.equal((await feedbackReport("2026-11")).total.count, 0);
  });

  test("HLV: một hội viên chấm nhiều lần vẫn là một người, chưa đủ 3 người thì không lộ điểm; đủ thì không kèm tên hay ngày", async () => {
    let v = await trainerFeedback(base.trainer.id, NOW);
    assert.deepEqual([v.members, v.result], [1, null]);
    const m3 = await db.member.create({ data: { code: "HV0003", fullName: "Hội viên C", phone: "0900000003" } });
    await send("CLASS", await booking(-1, "ATTENDED", base.member2.id), { memberId: base.member2.id, comment: "Vui" });
    await send("CLASS", await booking(-1, "ATTENDED", m3.id), { memberId: m3.id, comment: "Ân cần" });
    v = await trainerFeedback(base.trainer.id, NOW);
    assert.deepEqual(v, { minMembers: 3, members: 3, result: { count: 4, session: 4.25, trainer: 4.75, comments: ["Ân cần", "Vui"] } });
  });
});
