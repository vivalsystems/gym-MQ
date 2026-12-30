/** Cổng hội viên và check-in QR (ADR-011): BR-28 tài khoản, BR-31 mã QR có hạn, BR-32 tự đặt/hủy lớp. */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

process.env.AUTH_SECRET = "khoa-kiem-thu-toi-thieu-32-ky-tu-0123456789";
const db = await setupDb("cong-hoi-vien");
const { today, addDays } = await import("../../src/lib/dates");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { checkIn } = await import("../../src/lib/services/checkin");
const { bookClass, selfBookClass, selfCancelBooking } = await import("../../src/lib/services/schedule");
const { BusinessError } = await import("../../src/lib/services/errors");
const { signQr, verifyQr } = await import("../../src/lib/services/qr-token");
const { activatePortal, issueActivationCode, setPortalActive, verifyPortalLogin } = await import("../../src/lib/services/portal-account");
const { memberCard, memberClasses, memberPackages } = await import("../../src/lib/services/portal");
const { loginBlocked } = await import("../../src/lib/services/login-guard");
const { audit } = await import("../../src/lib/services/audit");
const { signSession, verifySession } = await import("../../src/lib/session");
const { signMemberSession, verifyMemberSession } = await import("../../src/lib/member-session");

let base: Awaited<ReturnType<typeof seedBasics>>;
let yoga = 0;
const T = today();
const HOUR = 3_600_000;
const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
const throws = (f: () => unknown, msg: RegExp) => assert.throws(f, (e: Error) => e instanceof BusinessError && msg.test(e.message));

let n = 10;
async function memberWithSub() {
  const id = n++;
  const m = await db.member.create({ data: { code: `HV10${id}`, fullName: `HV ${id}`, phone: `09220000${id}` } });
  await createSubscription({
    memberId: m.id, packageId: base.month.id, discount: 0, saleEmployeeId: base.sale.id, trainerId: null,
    initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(T, -1),
  });
  return m;
}
async function portalMember() {
  const m = await memberWithSub();
  const { code } = await issueActivationCode(m.id);
  assert.ok(await activatePortal(m.code, code, "mat-khau-8"));
  return m;
}
const classAt = (startAt: Date, capacity = 5) =>
  db.classSession.create({ data: { classTypeId: yoga, trainerId: base.trainer.id, room: "P1", startAt, endAt: new Date(startAt.getTime() + HOUR), capacity } });
/** 10:00 sáng của ngày cách hôm nay d ngày */
const at10 = (d: number) => new Date(addDays(T, d).getTime() + 10 * HOUR);

before(async () => {
  base = await seedBasics(db);
  yoga = (await db.classType.create({ data: { name: "Yoga" } })).id;
});

describe("BR-28: tài khoản cổng hội viên", () => {
  test("Mã kích hoạt dùng một lần, CSDL không lưu mã gốc, đăng nhập được bằng mã HV hoặc SĐT", async () => {
    const m = await memberWithSub();
    const { code } = await issueActivationCode(m.id);
    assert.match(code, /^\d{8}$/);
    const acc = await db.memberAccount.findUniqueOrThrow({ where: { memberId: m.id } });
    assert.ok(!JSON.stringify(acc).includes(code));
    assert.equal(await activatePortal(m.code, code === "00000000" ? "11111111" : "00000000", "mat-khau-8"), null, "mã sai");
    await rejects(activatePortal(m.code, code, "ngan"), /tối thiểu 8/);
    assert.ok(await activatePortal(m.code, `${code.slice(0, 4)} ${code.slice(4)}`, "mat-khau-8"), "chấp nhận mã gõ có dấu cách");
    assert.equal(await activatePortal(m.code, code, "mat-khau-khac"), null, "dùng lại mã");
    assert.ok(await verifyPortalLogin(m.code.toLowerCase(), "mat-khau-8"));
    assert.ok(await verifyPortalLogin(m.phone, "mat-khau-8"));
    assert.equal(await verifyPortalLogin(m.code, "sai-mat-khau"), null);
  });

  test("Mã hết hạn theo PORTAL_ACTIVATION_HOURS", async () => {
    const m = await memberWithSub();
    const now = new Date();
    const { code } = await issueActivationCode(m.id, now);
    assert.equal(await activatePortal(m.code, code, "mat-khau-8", new Date(now.getTime() + 48 * HOUR)), null);
    assert.ok(await activatePortal(m.code, code, "mat-khau-8", new Date(now.getTime() + 47 * HOUR)));
  });

  test("Cấp lại mã: mật khẩu cũ hết dùng, phiên cũ bị loại (sessionVersion tăng)", async () => {
    const m = await portalMember();
    const v1 = (await db.memberAccount.findUniqueOrThrow({ where: { memberId: m.id } })).sessionVersion;
    await issueActivationCode(m.id);
    assert.equal(await verifyPortalLogin(m.code, "mat-khau-8"), null);
    assert.equal((await db.memberAccount.findUniqueOrThrow({ where: { memberId: m.id } })).sessionVersion, v1 + 1);
  });

  test("Khóa cổng: không đăng nhập, không cấp mã, mã QR vừa phát cũng hết dùng; mở khóa thì dùng lại được", async () => {
    const m = await portalMember();
    const qr = signQr(m.id, 60);
    await setPortalActive(m.id, false);
    assert.equal(await verifyPortalLogin(m.code, "mat-khau-8"), null);
    await rejects(issueActivationCode(m.id), /đang khóa/);
    await rejects(checkIn(qr), /đã khóa/);
    await rejects(setPortalActive(m.id, false), /đã thay đổi/);
    await setPortalActive(m.id, true);
    assert.ok(await verifyPortalLogin(m.code, "mat-khau-8"));
  });

  test("Token hội viên và token nhân viên không dùng lẫn được", async () => {
    const mt = await signMemberSession({ memberId: 1, v: 1 });
    const st = await signSession({ userId: 1, username: "admin", role: "ADMIN", employeeId: null, fullName: "A" });
    assert.equal(await verifySession(mt), null);
    assert.equal(await verifyMemberSession(st), null);
    assert.equal((await verifyMemberSession(mt))?.memberId, 1);
    assert.equal((await verifySession(st))?.role, "ADMIN");
  });

  test("BR-26: đếm sai của cổng hội viên tách khỏi nhân viên, cùng IP không khóa lẫn nhau", async () => {
    for (let i = 0; i < 20; i++) await audit(null, "LOGIN_FAIL", "MemberAccount", "HV9999", "sai", undefined, "10.9.9.9");
    assert.equal((await loginBlocked("HV9999", "10.9.9.9", new Date(), "MemberAccount")).blocked, true);
    assert.equal((await loginBlocked("letan", "10.9.9.9")).blocked, false);
  });

  test("Dữ liệu cổng chỉ của chính hội viên, không lộ người đặt khác", async () => {
    const a = await portalMember(), b = await portalMember();
    const c = await classAt(at10(3));
    await selfBookClass(c.id, b.id);
    const pa = await memberPackages(a.id);
    assert.equal(pa.subs.length, 1);
    assert.equal(pa.subs[0].debt, 600_000);
    assert.equal((await memberCard(a.id)).upcoming.length, 0);
    const view = await memberClasses(a.id);
    const row = view.classes.find((x) => x.id === c.id)!;
    assert.equal(row.left, 4);
    assert.equal(row.booking, null);
    assert.ok(!JSON.stringify(view).includes(b.fullName));
  });

  test("Trang chính: liệt kê mọi gói dùng được hôm nay, gói tính khi check-in đứng đầu; bỏ gói hết buổi, chưa tới ngày, hết hạn", async () => {
    const m = await memberWithSub();
    const goc = await db.subscription.findFirstOrThrow({ where: { memberId: m.id } });
    const them = (code: string, packageName: string, khac: object) => {
      return db.subscription.create({ data: { ...goc, id: undefined, code, packageName, ...khac } });
    };
    await them("TC1", "Yoga", { gymAccess: false, endDate: addDays(goc.endDate, 60) });
    await them("TC2", "PT còn buổi", { packageType: "PT", sessionsTotal: 12, sessionsUsed: 3, gymAccess: false });
    await them("TC3", "PT hết buổi", { packageType: "PT", sessionsTotal: 12, sessionsUsed: 12, gymAccess: false });
    await them("TC4", "Chưa tới ngày", { startDate: addDays(T, 5) });
    await them("TC5", "Hết hạn", { startDate: addDays(T, -40), endDate: addDays(T, -10) });
    const { packages } = await memberCard(m.id);
    assert.deepEqual(packages.map((s) => s.packageName), [goc.packageName, "Yoga", "PT còn buổi"]);
    assert.equal(packages[0].id, (await checkIn(m.code)).subscriptionId);
  });
});

describe("BR-31: mã QR check-in", () => {
  test("Mã toàn chữ số, hết hạn đúng QR_TTL_SECONDS, sửa một chữ số là bị từ chối", () => {
    const now = new Date("2026-12-22T03:00:00Z");
    const t = signQr(42, 60, now);
    assert.match(t, /^\d{40}$/);
    assert.equal(verifyQr(t, now), 42);
    assert.equal(verifyQr(t, new Date(now.getTime() + 59_000)), 42);
    throws(() => verifyQr(t, new Date(now.getTime() + 60_000)), /hết hạn/);
    for (let i = 0; i < 40; i++) {
      const bad = t.slice(0, i) + ((Number(t[i]) + 1) % 10) + t.slice(i + 1);
      throws(() => verifyQr(bad, now), /không hợp lệ/);
    }
  });

  test("Quét QR: check-in như gõ mã (BR-07, BR-08), kèm cảnh báo nợ", async () => {
    const m = await portalMember();
    const r = await checkIn(signQr(m.id, 60));
    assert.equal(r.byQr, true);
    assert.equal(r.memberCode, m.code);
    assert.ok(r.warnings.some((w) => w.includes("Còn nợ")));
    await rejects(checkIn(signQr(m.id, 60)), /chưa check-out/);
  });

  test("Hội viên chưa có tài khoản cổng thì mã QR không dùng được", async () => {
    const m = await memberWithSub();
    await rejects(checkIn(signQr(m.id, 60)), /không dùng được/);
  });
});

describe("BR-32: hội viên tự đặt và hủy lớp", () => {
  test("Đặt, hủy rồi đặt lại; không đặt trùng; vẫn theo BR-10", async () => {
    const m = await portalMember();
    const c = await classAt(at10(2), 1);
    const b = await selfBookClass(c.id, m.id);
    await rejects(selfBookClass(c.id, m.id), /đủ chỗ|đã đặt/);
    await rejects(selfBookClass(c.id, (await portalMember()).id), /đủ chỗ/);
    await selfCancelBooking(b.id, m.id);
    await rejects(selfCancelBooking(b.id, m.id), /không còn hủy/);
    assert.equal((await selfBookClass(c.id, m.id)).id, b.id);
  });

  test("Không đặt lớp đã bắt đầu, quá 7 ngày, hoặc chồng giờ lớp đã đặt; lễ tân đặt hộ vẫn được", async () => {
    const m = await portalMember();
    const c = await classAt(at10(4));
    await rejects(selfBookClass(c.id, m.id, new Date(c.startAt.getTime() + 60_000)), /đã bắt đầu/);
    const far = await classAt(at10(8));
    await rejects(selfBookClass(far.id, m.id), /tối đa 7 ngày/);
    await selfBookClass(c.id, m.id);
    const clash = await classAt(new Date(c.startAt.getTime() + HOUR / 2));
    await rejects(selfBookClass(clash.id, m.id), /Trùng giờ/);
    const next = await classAt(c.endAt);
    await selfBookClass(next.id, m.id); // lớp liền sau, không chồng
    await bookClass(clash.id, m.id);
    await bookClass(far.id, m.id);
  });

  test("Tự hủy muộn nhất 2 giờ trước giờ lớp; không hủy được chỗ của người khác", async () => {
    const m = await portalMember(), other = await portalMember();
    const c = await classAt(at10(5));
    const b = await selfBookClass(c.id, m.id);
    await rejects(selfCancelBooking(b.id, other.id), /Không tìm thấy/);
    await rejects(selfCancelBooking(b.id, m.id, new Date(c.startAt.getTime() - 2 * HOUR + 1)), /ít nhất 2 giờ/);
    await selfCancelBooking(b.id, m.id, new Date(c.startAt.getTime() - 2 * HOUR));
    assert.equal((await db.classBooking.findUniqueOrThrow({ where: { id: b.id } })).status, "CANCELLED");
  });
});
