import { db, type Tx } from "../db";
import { startOfDay } from "../dates";
import { ASSUMED_METHOD } from "../constants";
import { comboError } from "../package-access";
import { encodeWeekdays, patternError, type PtPattern } from "../pt-pattern";
import { nextCode } from "./codes";
import { isUniqueViolation, lockRow, runTx } from "./concurrency";
import { assertBiz } from "./errors";
import { assertPortalPassword, hashPortalPassword, issueActivationCode, matchPortalPassword } from "./portal-account";
import { planMessage } from "./pt-schedule";
import { createSubscriptionTx } from "./subscription";

/**
 * BR-36, BR-37 (docs/adr/ADR-016): khách tự đăng ký trên trang công khai, lễ tân gọi xác nhận rồi duyệt.
 *
 *   PENDING --duyệt--> APPROVED (sinh hội viên, đăng ký từng gói, phiếu thu giả định cho từng gói, tài khoản cổng trong một transaction)
 *   PENDING --từ chối--> REJECTED (xóa họ tên, số điện thoại, ghi chú, mật khẩu)
 */

/** Đổi nội dung ô đồng ý trên trang /dang-ky thì đổi mã này, để biết khách đã đồng ý với bản nào. */
export const CONSENT_VERSION = "GYM-DLCN-02/2026-12-29";
export const REG_NOTE_MAX = 300;
const NAME_MAX = 100;
const ASSUMED_NOTE = "Giả định đã thu đủ khi duyệt đăng ký trực tuyến";

/** "+84 912.345.678" -> "0912345678" */
export const normalizePhone = (raw: string) => raw.replace(/[\s.\-()]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");

export type RegistrationInput = {
  fullName: string; phone: string; packageIds: number[]; weekdays: number[]; startTime: string; note: string | null; consent: boolean;
  /** Mật khẩu cổng hội viên khách tự đặt; CSDL chỉ lưu bản băm */
  password: string;
};

/**
 * Khách gửi đăng ký. Trả về true nếu đã ghi, false nếu số này đang có một đăng ký chờ (giữ bản đầu tiên).
 * Số đã thuộc một hội viên vẫn được ghi để lễ tân gọi lại, và bị chặn ở bước duyệt. Nơi gọi phải trả cho khách
 * CÙNG một câu trong mọi trường hợp, để người lạ không dò được số nào là hội viên.
 *
 * Cùng một số mà hai lần gửi đặt hai mật khẩu khác nhau thì không biết mật khẩu nào của chủ số: bỏ mật khẩu đã lưu,
 * duyệt sẽ cấp mã kích hoạt. Nhờ vậy người lạ gửi trước bằng số của khách không vào được tài khoản của khách.
 */
export async function submitRegistration(input: RegistrationInput, now = new Date()): Promise<boolean> {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  const phone = normalizePhone(input.phone);
  const note = input.note?.trim() || null;
  assertBiz(fullName.length >= 2 && fullName.length <= NAME_MAX, "Nhập họ tên");
  assertBiz(/^0\d{9}$/.test(phone), "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0");
  assertBiz(!note || note.length <= REG_NOTE_MAX, `Ghi chú tối đa ${REG_NOTE_MAX} ký tự`);
  const err = patternError(wishPattern(input));
  assertBiz(!err, err ?? "");
  assertBiz(input.consent, "Vui lòng tích ô đồng ý để phòng gym được liên hệ lại");
  assertPortalPassword(input.password);
  const packages = await chosenPackages(input.packageIds);
  const open = await db.onlineRegistration.findUnique({ where: { openPhone: phone } });
  if (open) return keepFirst(phone, input.password, open.passwordHash);
  try {
    await db.onlineRegistration.create({
      data: {
        fullName, phone, openPhone: phone, packages: { create: packages.map((p) => ({ packageId: p.id })) }, weekdays: encodeWeekdays(input.weekdays), startTime: input.startTime, note,
        consentAt: now, consentVersion: CONSENT_VERSION, passwordHash: await hashPortalPassword(input.password),
      },
    });
    return true;
  } catch (e) {
    if (!isUniqueViolation(e, "openPhone")) throw e;
    const first = await db.onlineRegistration.findUnique({ where: { openPhone: phone } });
    return keepFirst(phone, input.password, first?.passwordHash ?? null);
  }
}

/** Giữ đăng ký chờ đầu tiên; mật khẩu lần này khác lần trước thì bỏ mật khẩu đã lưu. */
async function keepFirst(phone: string, password: string, hash: string | null): Promise<false> {
  // openPhone chỉ có khi còn chờ, nên không đụng tới đăng ký vừa được duyệt
  if (!(await matchPortalPassword(password, hash))) await db.onlineRegistration.updateMany({ where: { openPhone: phone }, data: { passwordHash: null } });
  return false;
}

/** Các gói đang bán theo danh sách id (bỏ id lặp); báo lỗi nếu có gói ngừng bán hoặc các gói không mua cùng nhau được (BR-36). */
async function chosenPackages(ids: number[], client: Tx | typeof db = db) {
  const unique = [...new Set(ids)];
  const packages = await client.package.findMany({ where: { id: { in: unique }, isActive: true }, orderBy: { id: "asc" } });
  assertBiz(packages.length === unique.length, "Chọn gói tập đang bán");
  const err = comboError(packages);
  assertBiz(!err, err ?? "");
  return packages;
}

/** Khung giờ khách mong muốn; thời lượng mặc định 60 phút, lễ tân đổi được khi duyệt. */
export const wishPattern = (r: { weekdays: number[]; startTime: string }): PtPattern => ({ weekdays: r.weekdays, startTime: r.startTime, durationMin: 60 });

export type ApproveInput = {
  id: number;
  /** Các gói chốt sau khi gọi xác nhận, có thể khác gói khách chọn lúc đầu */
  packageIds: number[];
  startDate: Date;
  /** HLV và khung giờ chỉ áp dụng cho gói PT (nhiều nhất một gói) */
  trainerId: number | null;
  ptPattern: PtPattern | null;
  staff: { name: string; employeeId: number | null };
};

/**
 * Duyệt: tất cả cùng thành công hoặc không có gì được tạo. Khách đã đặt mật khẩu thì tài khoản cổng dùng được ngay
 * (activation = null); chưa có thì cấp mã kích hoạt, trả về đúng một lần (BR-28).
 */
export async function approveRegistration(input: ApproveInput, now = new Date()) {
  return runTx(async (tx) => {
    await lockRow(tx, "registration", input.id); // BR-23: hai lễ tân cùng bấm Duyệt chỉ tạo một hội viên
    const r = await tx.onlineRegistration.findUnique({ where: { id: input.id } });
    assertBiz(r, "Không tìm thấy đăng ký");
    assertBiz(r.status === "PENDING" && r.fullName && r.phone, "Đăng ký này đã được xử lý");
    assertBiz(startOfDay(input.startDate) >= startOfDay(now), "Ngày bắt đầu không được ở quá khứ");
    const existed = await tx.member.findUnique({ where: { phone: r.phone } });
    assertBiz(!existed, `Số điện thoại đã có hồ sơ ${existed?.code}. Đăng ký gói trên hồ sơ đó, không tạo hồ sơ thứ hai.`);
    const packages = await chosenPackages(input.packageIds, tx);
    assertBiz(!input.ptPattern || packages.some((p) => p.type === "PT"), "Chỉ gói PT mới có lịch tập cố định");

    const member = await tx.member.create({
      data: { code: await nextCode(tx, "member"), fullName: r.fullName, phone: r.phone, note: r.note, joinedAt: now },
    });
    // BR-37: giả định lễ tân đã thu đủ tiền. Không gán nhân viên tư vấn nên không sinh hoa hồng sale trên tiền giả định.
    const items = [];
    let planText: string | null = null;
    for (const pkg of packages) {
      const isPt = pkg.type === "PT";
      const sub = await createSubscriptionTx(tx, {
        memberId: member.id, packageId: pkg.id, startDate: input.startDate, discount: 0, saleEmployeeId: null, trainerId: isPt ? input.trainerId : null,
        initialPayment: pkg.price, paymentMethod: ASSUMED_METHOD, paymentNote: ASSUMED_NOTE, receivedById: input.staff.employeeId, ptPattern: isPt ? input.ptPattern : null,
        registrationId: r.id,
      });
      if ("plan" in sub && sub.plan) planText = planMessage(sub.plan);
      items.push({ sub, payment: await tx.payment.findFirst({ where: { subscriptionId: sub.id }, select: { code: true, amount: true } }) });
    }
    if (r.passwordHash) await tx.memberAccount.create({ data: { memberId: member.id, passwordHash: r.passwordHash } });
    const activation = r.passwordHash ? null : await issueActivationCode(member.id, now, tx);
    await tx.onlineRegistration.update({
      where: { id: r.id },
      data: { status: "APPROVED", openPhone: null, passwordHash: null, handledAt: now, handledBy: input.staff.name, memberId: member.id },
    });
    return { member, items, activation, planText };
  });
}

/**
 * Từ chối: đã hết mục đích xử lý nên xóa dữ liệu cá nhân, chỉ giữ gói, khung giờ, lý do để thống kê
 * (Luật 91/2025/QH15, Điều 14 khoản 1 điểm b).
 */
export async function rejectRegistration(id: number, reason: string, staffName: string, now = new Date()) {
  const rejectReason = reason.trim();
  assertBiz(rejectReason.length >= 3 && rejectReason.length <= REG_NOTE_MAX, "Nhập lý do từ chối");
  // Cập nhật có điều kiện (BR-23): không từ chối đè lên đăng ký vừa được người khác duyệt
  return runTx(async (tx) => {
    await lockRow(tx, "registration", id);
    const r = await tx.onlineRegistration.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "REJECTED", openPhone: null, fullName: null, phone: null, note: null, passwordHash: null, rejectReason, handledAt: now, handledBy: staffName },
    });
    assertBiz(r.count === 1, "Đăng ký này đã được xử lý");
  });
}

/** Số đăng ký chờ duyệt (nhãn trên menu và Tổng quan). */
export const pendingRegistrationCount = () => db.onlineRegistration.count({ where: { status: "PENDING" } });

const MAX_PENDING = 50;

/** Trang lễ tân: đăng ký chờ (cũ trước) kèm hồ sơ trùng số điện thoại nếu có, rồi 10 đăng ký xử lý gần nhất. */
export async function staffRegistrations() {
  const include = { packages: { select: { packageId: true, package: { select: { name: true } } }, orderBy: { packageId: "asc" as const } }, member: { select: { id: true, code: true } }, subscriptions: { select: { id: true, code: true, packageName: true }, orderBy: { id: "asc" as const } } };
  const [pending, handled] = await Promise.all([
    db.onlineRegistration.findMany({ where: { status: "PENDING" }, include, orderBy: { id: "asc" }, take: MAX_PENDING }),
    db.onlineRegistration.findMany({ where: { status: { not: "PENDING" } }, include, orderBy: { handledAt: "desc" }, take: 10 }),
  ]);
  const same = await db.member.findMany({ where: { phone: { in: pending.map((r) => r.phone ?? "") } }, select: { id: true, code: true, fullName: true, phone: true } });
  const byPhone = new Map(same.map((m) => [m.phone, m]));
  // Bản băm mật khẩu không rời khỏi tầng nghiệp vụ, giao diện chỉ cần biết khách đã đặt hay chưa
  return [...pending, ...handled].map(({ passwordHash, ...r }) => ({ ...r, hasPassword: !!passwordHash, existing: r.status === "PENDING" && r.phone ? (byPhone.get(r.phone) ?? null) : null }));
}
