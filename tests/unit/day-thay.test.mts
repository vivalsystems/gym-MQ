/**
 * BR-27 (ADR-010): đổi HLV dạy thay cho buổi lớp, buổi PT. Tranh chấp nhiều luồng: tests/pg/tranh-chap.test.mts.
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("day-thay");
const { today, addDays, vnDate } = await import("../../src/lib/dates");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { createClassSession, createPtSession, completePtSession } = await import("../../src/lib/services/schedule");
const { substituteTrainer, affectedSessions } = await import("../../src/lib/services/day-thay");
const { BusinessError } = await import("../../src/lib/services/errors");

const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
const at = (days: number, hour: number) => new Date(addDays(today(), days).getTime() + hour * 3600_000);

let base: Awaited<ReturnType<typeof seedBasics>>;
let A: { id: number }, B: { id: number }, C: { id: number }, off: { id: number }, classTypeId: number;
before(async () => {
  base = await seedBasics(db);
  A = base.trainer;
  const mk = (code: string, fullName: string, status = "ACTIVE") =>
    db.employee.create({ data: { code, fullName, position: "TRAINER", status, baseSalary: 7_000_000, startDate: vnDate(2025, 1, 1) } });
  B = await mk("NV101", "HLV B");
  C = await mk("NV102", "HLV C");
  off = await mk("NV103", "HLV đã nghỉ việc", "INACTIVE");
  classTypeId = (await db.classType.create({ data: { name: "Yoga" } })).id;
});

let hour = 6;
async function classOf(trainerId: number, days = 3) {
  const startAt = at(days, hour++);
  return createClassSession({ classTypeId, trainerId, room: "P1", startAt, endAt: new Date(startAt.getTime() + 3600_000), capacity: 10 });
}

describe("BR-27: đổi HLV dạy thay", () => {
  test("Chuyển buổi lớp cho B: lưu HLV ban đầu và lý do; đổi tiếp vẫn giữ A là HLV ban đầu; trả về A thì xóa dấu dạy thay", async () => {
    const s = await classOf(A.id);
    const r = await substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: B.id, reason: "A nghỉ ốm" });
    assert.equal(r.originalTrainerId, A.id);
    let row = await db.classSession.findUniqueOrThrow({ where: { id: s.id } });
    assert.deepEqual([row.trainerId, row.originalTrainerId, row.substituteReason], [B.id, A.id, "A nghỉ ốm"]);

    await substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: C.id, reason: "B bận đột xuất" });
    row = await db.classSession.findUniqueOrThrow({ where: { id: s.id } });
    assert.deepEqual([row.trainerId, row.originalTrainerId], [C.id, A.id]);

    const back = await substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: A.id, reason: "A đi làm lại" });
    assert.equal(back.backToOriginal, true);
    row = await db.classSession.findUniqueOrThrow({ where: { id: s.id } });
    assert.deepEqual([row.trainerId, row.originalTrainerId, row.substituteReason], [A.id, null, null]);
  });

  test("Từ chối: thiếu lý do, trùng HLV hiện tại, không phải HLV, HLV đã nghỉ việc", async () => {
    const s = await classOf(A.id);
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: B.id, reason: "ốm" }), /lý do/);
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: A.id, reason: "A nghỉ ốm" }), /trùng HLV hiện tại/);
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: base.sale.id, reason: "A nghỉ ốm" }), /phải là HLV/);
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: off.id, reason: "A nghỉ ốm" }), /phải là HLV/);
    assert.equal((await db.classSession.findUniqueOrThrow({ where: { id: s.id } })).trainerId, A.id);
  });

  test("BR-09: người dạy thay đã có lịch chồng giờ thì không nhận được", async () => {
    const s = await classOf(A.id);
    // B có lớp khác bắt đầu giữa buổi của A
    await createClassSession({ classTypeId, trainerId: B.id, room: "P2", startAt: new Date(s.startAt.getTime() + 30 * 60_000), endAt: new Date(s.endAt.getTime() + 30 * 60_000), capacity: 5 });
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: B.id, reason: "A nghỉ ốm" }), /trùng thời gian/);
  });

  test("Chỉ đổi buổi chưa diễn ra và đang lên lịch", async () => {
    const s = await classOf(A.id);
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: B.id, reason: "A nghỉ ốm", now: new Date(s.startAt.getTime() + 60_000) }), /đã bắt đầu/);
    await db.classSession.update({ where: { id: s.id }, data: { status: "CANCELLED" } });
    await rejects(substituteTrainer({ kind: "CLASS", id: s.id, newTrainerId: B.id, reason: "A nghỉ ốm" }), /đã lên lịch/);
  });

  test("Buổi PT: người dạy thay nhận hoa hồng buổi đó, gói PT vẫn thuộc HLV phụ trách", async () => {
    const sub = await createSubscription({
      memberId: base.member.id, packageId: base.pt12.id, discount: 0, saleEmployeeId: base.sale.id, trainerId: A.id,
      initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(today(), -1),
    });
    const pt = await createPtSession({ subscriptionId: sub.id, startAt: at(4, 9), durationMin: 60 });
    await substituteTrainer({ kind: "PT", id: pt.id, newTrainerId: B.id, reason: "A đi thi đấu" });
    await completePtSession(pt.id);
    const com = await db.commission.findFirstOrThrow({ where: { ptSessionId: pt.id } });
    assert.equal(com.employeeId, B.id);
    assert.equal((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).trainerId, A.id);
  });

  test("Tiện ích HLV nghỉ: liệt kê đủ buổi lớp và PT của A trong khoảng, chỉ gợi ý HLV còn rảnh", async () => {
    const day = 6;
    const s1 = await createClassSession({ classTypeId, trainerId: A.id, room: "P1", startAt: at(day, 8), endAt: at(day, 9), capacity: 10 });
    const s2 = await createClassSession({ classTypeId, trainerId: A.id, room: "P1", startAt: at(day, 17), endAt: at(day, 18), capacity: 10 });
    await createClassSession({ classTypeId, trainerId: B.id, room: "P2", startAt: at(day, 8), endAt: at(day, 9), capacity: 10 }); // B bận 8h
    await createClassSession({ classTypeId, trainerId: A.id, room: "P1", startAt: at(day + 1, 8), endAt: at(day + 1, 9), capacity: 10 }); // ngoài khoảng
    const list = await affectedSessions(A.id, addDays(today(), day), addDays(today(), day + 1));
    assert.deepEqual(list.map((x) => x.id), [s1.id, s2.id]);
    assert.deepEqual(list[0].freeTrainers.map((t) => t.id), [C.id]); // B bận, người nghỉ việc không được gợi ý
    assert.deepEqual(list[1].freeTrainers.map((t) => t.id).sort(), [B.id, C.id].sort());
  });
});
