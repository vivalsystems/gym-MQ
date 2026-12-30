import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { CALL_RESULTS, PROSPECT_OWNER_POSITIONS, type CallResult, type Role } from "../constants";
import { startOfDay } from "../dates";
import { normalizePhone } from "../phone";
import { nextCode } from "./codes";
import { isUniqueViolation, lockRow, runTx } from "./concurrency";
import { assertBiz, BusinessError } from "./errors";
import { createSubscriptionTx, type CreateSubscriptionInput } from "./subscription";

/**
 * BR-41 (docs/adr/ADR-020): khách tiềm năng, người đã hỏi giá mà chưa mua.
 *
 *   OPEN --đồng ý mua--> AGREED --lễ tân lập gói--> WON (sinh hội viên và đăng ký gói, hoa hồng cho người phụ trách)
 *   OPEN, AGREED --hẹn gọi lại, không nghe máy--> OPEN
 *   OPEN, AGREED --không mua--> LOST (xóa họ tên, số điện thoại, ghi chú)
 *
 * Khách tới quầy mua ngay thì lễ tân lập gói thẳng từ OPEN.
 */
export const PROSPECT_NOTE_MAX = 300;
const NAME_MAX = 100;
const ACTIVE = ["OPEN", "AGREED"];
export const isOpen = (p: { status: string }) => ACTIVE.includes(p.status);

type Scope = Prisma.ProspectWhereInput | undefined;
export type ProspectInfo = { fullName: string; phone: string; packageId: number | null; note: string | null };

async function cleanInfo(d: ProspectInfo, keepPackageId?: number | null) {
  const fullName = d.fullName.trim().replace(/\s+/g, " ");
  const phone = normalizePhone(d.phone);
  const note = d.note?.trim() || null;
  assertBiz(fullName.length >= 2, "Nhập họ tên");
  assertBiz(fullName.length <= NAME_MAX, `Họ tên tối đa ${NAME_MAX} ký tự`);
  assertBiz(/^0\d{9}$/.test(phone), "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0");
  assertBiz(!note || note.length <= PROSPECT_NOTE_MAX, `Ghi chú tối đa ${PROSPECT_NOTE_MAX} ký tự`);
  if (d.packageId && d.packageId !== keepPackageId) assertBiz(await db.package.findFirst({ where: { id: d.packageId, isActive: true } }), "Chọn gói tập đang bán");
  return { fullName, phone, openPhone: phone, packageId: d.packageId, note };
}

/** Mỗi số chỉ một người chăm. Báo tên người đang chăm để hai nhân viên tự trao đổi, không báo gì về khách. */
async function takenError(phone: string) {
  const other = await db.prospect.findUnique({ where: { openPhone: phone }, select: { owner: { select: { fullName: true } } } });
  return new BusinessError(`Số này đã có trong danh sách khách tiềm năng${other ? `, ${other.owner.fullName} đang phụ trách` : ""}.`);
}

async function guardPhone<T>(phone: string, exceptId: number | null, write: () => Promise<T>): Promise<T> {
  const other = await db.prospect.findUnique({ where: { openPhone: phone }, select: { id: true } });
  if (other && other.id !== exceptId) throw await takenError(phone);
  try {
    return await write();
  } catch (e) {
    if (isUniqueViolation(e, "openPhone")) throw await takenError(phone);
    throw e;
  }
}

async function assertOwner(ownerId: number | null) {
  const e = ownerId ? await db.employee.findUnique({ where: { id: ownerId } }) : null;
  assertBiz(e && e.status === "ACTIVE" && PROSPECT_OWNER_POSITIONS.includes(e.position), "Chọn nhân viên phụ trách đang làm việc");
  return e;
}

/** Ngày hẹn gọi: từ hôm nay trở đi. */
function callDate(d: Date | null, now: Date) {
  assertBiz(d, "Chọn ngày hẹn gọi lại");
  assertBiz(startOfDay(d) >= startOfDay(now), "Ngày hẹn gọi lại không được ở quá khứ");
  return startOfDay(d);
}

export async function createProspect(input: ProspectInfo & { ownerId: number | null; nextCallAt: Date | null; consent: boolean }, now = new Date()) {
  const info = await cleanInfo(input);
  const owner = await assertOwner(input.ownerId);
  const nextCallAt = callDate(input.nextCallAt, now);
  assertBiz(input.consent, "Hỏi khách và tích ô đồng ý trước khi lưu số điện thoại");
  return guardPhone(info.phone, null, () => db.prospect.create({ data: { ...info, ownerId: owner.id, nextCallAt, consentAt: now, createdAt: now } }));
}

export async function updateProspect(id: number, scope: Scope, input: ProspectInfo) {
  const p = await db.prospect.findFirst({ where: { AND: [{ id }, scope ?? {}] } });
  assertBiz(p, "Không tìm thấy khách");
  const info = await cleanInfo(input, p.packageId);
  // Cập nhật có điều kiện (BR-23): không ghi lại tên, số vào khách vừa được đóng ở máy khác
  const r = await guardPhone(info.phone, id, () => db.prospect.updateMany({ where: { id, status: { in: ACTIVE } }, data: info }));
  assertBiz(r.count === 1, "Khách này đã được đóng");
}

/** Đổi người phụ trách, ví dụ khi nhân viên nghỉ việc. */
export async function transferProspect(id: number, ownerId: number) {
  const owner = await assertOwner(ownerId);
  const r = await db.prospect.updateMany({ where: { id, status: { in: ACTIVE } }, data: { ownerId: owner.id } });
  assertBiz(r.count === 1, "Khách này đã được đóng");
  return owner;
}

export type CallInput = { id: number; result: CallResult; nextCallAt: Date | null; note: string | null; actorName: string };

/** Ghi kết quả một lần gọi và chuyển trạng thái theo sơ đồ ở đầu tệp. */
export async function recordCall(input: CallInput, scope: Scope, now = new Date()) {
  assertBiz(CALL_RESULTS.includes(input.result), "Chọn kết quả cuộc gọi");
  const note = input.note?.trim() || null;
  assertBiz(!note || note.length <= PROSPECT_NOTE_MAX, `Ghi chú tối đa ${PROSPECT_NOTE_MAX} ký tự`);
  const lost = input.result === "LOST";
  assertBiz(!lost || (note && note.length >= 3), "Nhập lý do khách không mua");
  const nextCallAt = input.result === "CALL_BACK" || input.result === "NO_ANSWER" ? callDate(input.nextCallAt, now) : null;
  return runTx(async (tx) => {
    await lockRow(tx, "prospect", input.id);
    const p = await tx.prospect.findFirst({ where: { AND: [{ id: input.id }, scope ?? {}] } });
    assertBiz(p, "Không tìm thấy khách");
    assertBiz(isOpen(p), "Khách này đã được đóng");
    // Lý do không mua lưu ở Prospect.lostReason để thống kê, không lưu lại ở lịch sử gọi
    await tx.prospectCall.create({ data: { prospectId: p.id, at: now, actorName: input.actorName, result: input.result, nextCallAt, note: lost ? null : note } });
    if (lost) {
      await tx.prospectCall.updateMany({ where: { prospectId: p.id }, data: { note: null } });
      return tx.prospect.update({ where: { id: p.id }, data: { status: "LOST", fullName: null, phone: null, openPhone: null, note: null, nextCallAt: null, lostReason: note, closedAt: now } });
    }
    return tx.prospect.update({ where: { id: p.id }, data: { status: input.result === "AGREED" ? "AGREED" : "OPEN", nextCallAt } });
  });
}

export type ConvertInput = Omit<CreateSubscriptionInput, "memberId" | "saleEmployeeId" | "registrationId"> & {
  prospectId: number;
  /** Hồ sơ trùng số mà lễ tân đã thấy trên màn hình; null = khách mới */
  existingMemberId: number | null;
};

/**
 * Lễ tân lập gói cho khách tiềm năng: tạo hồ sơ hội viên (hoặc dùng hồ sơ trùng số), đăng ký gói, đóng khách, tất cả trong
 * một transaction. Người hưởng hoa hồng luôn là người phụ trách, không lấy từ form.
 */
export async function convertProspect({ prospectId, existingMemberId, ...input }: ConvertInput, now = new Date()) {
  return runTx(async (tx) => {
    await lockRow(tx, "prospect", prospectId);
    const p = await tx.prospect.findUnique({ where: { id: prospectId }, include: { member: true, subscription: true } });
    assertBiz(p, "Không tìm thấy khách");
    // BR-24: gửi lặp cùng form thì trả lại đăng ký đã tạo
    if (p.member && p.subscription && input.requestKey && p.subscription.requestKey === input.requestKey) {
      return { sub: { ...p.subscription, plan: null }, member: p.member, created: false, reactivated: false, replayed: true };
    }
    assertBiz(isOpen(p) && p.fullName && p.phone, "Khách này đã được đóng");
    const existed = await tx.member.findUnique({ where: { phone: p.phone } });
    assertBiz((existed?.id ?? null) === existingMemberId, existed ? `Số điện thoại này đã có hồ sơ ${existed.code}. Tải lại trang để lập gói vào hồ sơ đó.` : "Hồ sơ của số điện thoại này vừa thay đổi. Tải lại trang rồi lập lại.");
    const reactivated = !!existed && existed.status !== "ACTIVE";
    const member = !existed
      ? await tx.member.create({ data: { code: await nextCode(tx, "member"), fullName: p.fullName, phone: p.phone, note: p.note, joinedAt: now } })
      : reactivated ? await tx.member.update({ where: { id: existed.id }, data: { status: "ACTIVE" } }) : existed;
    // createSubscriptionTx tự đóng khách tiềm năng cùng số, cùng người phụ trách
    const sub = await createSubscriptionTx(tx, { ...input, memberId: member.id, saleEmployeeId: p.ownerId });
    assertBiz("plan" in sub, "Khóa gửi đã dùng cho đăng ký khác. Tải lại trang rồi nhập lại.");
    return { sub, member, created: !existed, reactivated, replayed: false };
  });
}

/** Khách để lễ tân lập gói, kèm hồ sơ hội viên trùng số nếu có. */
export async function prospectForSale(id: number) {
  const p = await db.prospect.findFirst({ where: { id, status: { in: ACTIVE } }, include: { owner: { select: { fullName: true, code: true } } } });
  if (!p?.phone || !p.fullName) return null;
  const existing = await db.member.findUnique({ where: { phone: p.phone }, select: { id: true, code: true, fullName: true, status: true } });
  return { id: p.id, fullName: p.fullName, phone: p.phone, packageId: p.packageId, owner: p.owner, existing };
}

const taskSelect = { id: true, fullName: true, phone: true, nextCallAt: true, package: { select: { name: true } }, owner: { select: { fullName: true } } } as const;
const dueWhere = (ownerId: number, now: Date) => ({ ownerId, status: "OPEN", nextCallAt: { lte: startOfDay(now) } });

export const dueProspects = (ownerId: number, now = new Date()) =>
  db.prospect.findMany({ where: dueWhere(ownerId, now), select: taskSelect, orderBy: [{ nextCallAt: "asc" }, { id: "asc" }] });
export const agreedProspects = () => db.prospect.findMany({ where: { status: "AGREED" }, select: taskSelect, orderBy: { id: "asc" } });

/** Số việc trên menu: khách mình cần gọi; Lễ tân và Quản lý cộng thêm khách chờ lập gói. */
export async function waitingProspectCount(v: { role: Role; employeeId: number | null }, now = new Date()) {
  const due = dueWhere(v.employeeId ?? -1, now);
  return db.prospect.count({ where: v.role === "SALES" ? due : { OR: [due, { status: "AGREED" }] } });
}

/** Nhân viên chọn được làm người phụ trách. */
export const prospectOwners = () =>
  db.employee.findMany({ where: { status: "ACTIVE", position: { in: PROSPECT_OWNER_POSITIONS } }, select: { id: true, fullName: true, code: true }, orderBy: { fullName: "asc" } });
