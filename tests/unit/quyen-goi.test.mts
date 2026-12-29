/** ADR-017: BR-38 quyền của gói (tập tự do, loại lớp nhóm) và việc chuyển dữ liệu của bản đang chạy. */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { seedBasics, setupDb } from "./helpers.mjs";

/** Chạy thẳng các tệp migration trên CSDL trong bộ nhớ (better-sqlite3 không kèm khai báo kiểu). */
type RawDb = { exec(sql: string): void; pragma(s: string): unknown[]; prepare(sql: string): { raw(): { all(): unknown[][] }; pluck(): { get(): unknown } } };
const Database = createRequire(import.meta.url)("better-sqlite3") as new (file: string) => RawDb;

const db = await setupDb("quyen-goi");
const { addDays, today } = await import("../../src/lib/dates");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { bookClass, selfBookClass } = await import("../../src/lib/services/schedule");
const { checkIn } = await import("../../src/lib/services/checkin");
const { memberClasses } = await import("../../src/lib/services/portal");
const { accessText, comboError, packageSummary } = await import("../../src/lib/package-access");
const { BusinessError } = await import("../../src/lib/services/errors");

const T = today();
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
let base: Awaited<ReturnType<typeof seedBasics>>;
let yogaClass: number, kickClass: number, yogaType: number;
let yoga: { id: number }, gym: { id: number };
let n = 0;
const member = () => db.member.create({ data: { code: `HV9${String(++n).padStart(3, "0")}`, fullName: `Học viên ${n}`, phone: `0977${String(n).padStart(6, "0")}` } });
const sell = (memberId: number, packageId: number) =>
  createSubscription({ memberId, packageId, startDate: T, discount: 0, saleEmployeeId: null, trainerId: null, initialPayment: 0, paymentMethod: "CASH", receivedById: null });

before(async () => {
  base = await seedBasics(db);
  const session = async (name: string, hour: number) => {
    const type = await db.classType.create({ data: { name } });
    const startAt = new Date(addDays(T, 1).getTime() + hour * 3_600_000);
    const s = await db.classSession.create({ data: { classTypeId: type.id, trainerId: base.trainer.id, room: "A", startAt, endAt: new Date(startAt.getTime() + 3_600_000), capacity: 20 } });
    return [type.id, s.id];
  };
  [yogaType, yogaClass] = await session("Yoga", 8);
  [, kickClass] = await session("Kickboxing", 10);
  yoga = await db.package.create({ data: { code: "GOI20", name: "Yoga 1 tháng", type: "MEMBERSHIP", durationDays: 30, price: 500_000, gymAccess: false, classAccess: String(yogaType) } });
  gym = await db.package.create({ data: { code: "GOI21", name: "Gói 1 tháng", type: "MEMBERSHIP", durationDays: 30, price: 600_000 } });
});

describe("BR-38: quyền vào lớp theo gói", () => {
  test("Gói Yoga đặt được lớp Yoga, không đặt được Kickboxing; gói tập tự do không đặt được lớp nào", async () => {
    const [a, b] = [await member(), await member()];
    await sell(a.id, yoga.id);
    await sell(b.id, gym.id);
    await bookClass(yogaClass, a.id);
    await rejects(bookClass(kickClass, a.id), /không gồm lớp Kickboxing/);
    await rejects(selfBookClass(yogaClass, b.id), /không gồm lớp Yoga/);
    await rejects(bookClass(yogaClass, (await member()).id), /không có gói còn hiệu lực/);
    const seen = async (id: number) => (await memberClasses(id)).classes.map((c) => [c.classType.name, c.included]);
    assert.deepEqual(await seen(a.id), [["Yoga", true], ["Kickboxing", false]]);
    assert.deepEqual(await seen(b.id), [["Yoga", false], ["Kickboxing", false]]);
    await sell(b.id, yoga.id); // mua thêm Yoga thì đặt được
    await selfBookClass(yogaClass, b.id);
  });

  test("Đổi quyền của gói không ảnh hưởng đăng ký đã bán", async () => {
    const m = await member();
    const p = await db.package.create({ data: { code: "GOI22", name: "Gói gồm mọi lớp", type: "MEMBERSHIP", durationDays: 30, price: 600_000, classAccess: "ALL" } });
    await sell(m.id, p.id);
    await db.package.update({ where: { id: p.id }, data: { classAccess: "NONE" } });
    await bookClass(kickClass, m.id);
  });

  test("Check-in: gói chỉ có lớp nhóm vẫn vào được, kèm nhắc lễ tân; có thêm gói tập tự do thì dùng gói đó, không nhắc", async () => {
    const [a, b] = [await member(), await member()];
    await sell(a.id, yoga.id);
    const only = await checkIn(a.code);
    assert.ok(only.warnings.some((w) => /không gồm tập tự do/.test(w)));
    await sell(b.id, gym.id);
    await sell(b.id, yoga.id);
    const both = await checkIn(b.code);
    assert.equal(both.packageName, "Gói 1 tháng");
    assert.ok(!both.warnings.some((w) => /không gồm tập tự do/.test(w)));
  });

  test("Mô tả quyền và quy tắc mua cùng nhau", () => {
    const names = new Map([[1, "Yoga"], [6, "Kickboxing"]]);
    assert.equal(accessText({ gymAccess: true, classAccess: "NONE" }, names), "Tập tự do");
    assert.equal(accessText({ gymAccess: true, classAccess: "ALL" }, names), "Tập tự do và mọi lớp nhóm");
    assert.equal(packageSummary({ type: "MEMBERSHIP", durationDays: 30, sessions: null, gymAccess: false, classAccess: "1,6" }, names), "Lớp Yoga, Kickboxing trong 30 ngày");
    const p = (id: number, gymAccess: boolean, classAccess: string, type = "MEMBERSHIP") => ({ id, name: `G${id}`, type, gymAccess, classAccess });
    assert.equal(comboError([p(1, true, "NONE"), p(2, false, "1"), p(3, false, "6"), p(4, true, "NONE", "PT")]), null);
    assert.match(comboError([p(1, true, "1,6"), p(2, false, "1")]) ?? "", /trùng quyền/);
    assert.equal(comboError([p(1, true, "1"), p(2, true, "6")]), null);
  });
});

describe("BR-38: nâng cấp CSDL đang có dữ liệu", () => {
  const dir = "prisma/migrations";
  const all = readdirSync(dir).filter((d) => /^\d/.test(d)).sort();
  const at = all.findIndex((d) => d.endsWith("quyen_theo_goi_nhieu_goi"));
  const run = (d: RawDb, names: string[]) => names.forEach((m) => d.exec(readFileSync(`${dir}/${m}/migration.sql`, "utf8")));

  test("Giữ nguyên đăng ký, gói đã bán có quyền mọi lớp, gói bán mới chỉ tập tự do, thêm gói Yoga và Kickboxing", () => {
    const d = new Database(":memory:");
    run(d, all.slice(0, at));
    d.exec(`
      INSERT INTO Package (id, code, name, type, durationDays, price) VALUES (1, 'GOI01', 'Gói 1 tháng', 'MEMBERSHIP', 30, 600000), (2, 'GOI07', 'Gói hè', 'MEMBERSHIP', 30, 450000);
      INSERT INTO ClassType (id, name) VALUES (3, 'Yoga');
      INSERT INTO Member (id, code, fullName, phone) VALUES (1, 'HV0001', 'A', '0900000001');
      INSERT INTO Subscription (id, code, memberId, packageId, packageName, packageType, durationDays, startDate, endDate, listPrice, finalAmount) VALUES (5, 'DK000001', 1, 1, 'Gói 1 tháng', 'MEMBERSHIP', 30, 0, 0, 600000, 600000);
      INSERT INTO OnlineRegistration (id, status, fullName, phone, openPhone, packageId, weekdays, startTime, consentAt, consentVersion) VALUES (8, 'PENDING', 'B', '0900000002', '0900000002', 2, '1', '18:00', 0, 'x');
      INSERT INTO OnlineRegistration (id, status, packageId, weekdays, startTime, consentAt, consentVersion, memberId, subscriptionId) VALUES (9, 'APPROVED', 1, '1', '18:00', 0, 'x', 1, 5);
    `);
    run(d, [all[at]]);
    assert.deepEqual(d.prepare("SELECT registrationId, packageId FROM OnlineRegistrationPackage ORDER BY 1").raw().all(), [[8, 2], [9, 1]]);
    assert.deepEqual(d.prepare("SELECT registrationId, gymAccess, classAccess FROM Subscription").raw().all(), [[9, 1, "ALL"]]);
    assert.deepEqual(d.prepare("SELECT id, fullName, openPhone, memberId FROM OnlineRegistration ORDER BY id").raw().all(), [[8, "B", "0900000002", null], [9, null, null, 1]]);
    const kick = d.prepare("SELECT id FROM ClassType WHERE name = 'Kickboxing'").pluck().get();
    assert.deepEqual(d.prepare("SELECT code, name, gymAccess, classAccess FROM Package ORDER BY id").raw().all(), [
      ["GOI01", "Gói 1 tháng", 1, "NONE"], ["GOI07", "Gói hè", 1, "NONE"], ["GOI08", "Yoga 1 tháng", 0, "3"], ["GOI09", "Kickboxing 1 tháng", 0, String(kick)],
    ]);
    assert.deepEqual(d.pragma("foreign_key_check"), []);
  });

  test("CSDL trống: không tự thêm gói nào", () => {
    const d = new Database(":memory:");
    run(d, all);
    assert.equal(d.prepare("SELECT count(*) FROM Package").pluck().get(), 0);
    assert.equal(d.prepare("SELECT count(*) FROM ClassType").pluck().get(), 0);
  });
});
