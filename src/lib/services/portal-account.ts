import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { db, type Tx } from "../db";
import { getNumber } from "../settings";
import { findMemberByKeyword } from "./checkin";
import { assertBiz } from "./errors";

// BR-28: vòng đời tài khoản cổng hội viên (ADR-011).
// Chưa cấp -> chờ kích hoạt (có mã, chưa có mật khẩu) -> đang dùng -> khóa/mở khóa. Quên mật khẩu = cấp lại mã.
// Khách đăng ký trực tuyến đã tự đặt mật khẩu thì duyệt xong là "đang dùng" luôn, không qua mã (BR-36).

/** Độ dài mật khẩu tối thiểu của hội viên (thiết lập kỹ thuật). bcrypt chỉ dùng 72 byte đầu nên chặn trên. */
export const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72;

/** Băm giả để thời gian phản hồi khi không có tài khoản giống khi sai mật khẩu (không lộ mã hội viên nào đã có tài khoản). */
const DUMMY_HASH = bcrypt.hashSync("khong-co-tai-khoan", 10);

/** Kiểm tra mật khẩu hội viên tự đặt (kích hoạt bằng mã, đăng ký trực tuyến). */
export function portalPasswordError(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Mật khẩu tối thiểu ${PASSWORD_MIN} ký tự`;
  return Buffer.byteLength(password) > PASSWORD_MAX_BYTES ? "Mật khẩu quá dài" : null;
}
function assertPortalPassword(password: string) {
  const err = portalPasswordError(password);
  assertBiz(!err, err ?? "");
}

export const hashPortalPassword = (password: string) => bcrypt.hash(password, 10);

/** So mật khẩu với bản băm; không có bản băm thì vẫn băm giả để thời gian như nhau. */
export async function matchPortalPassword(password: string, hash: string | null | undefined) {
  const match = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return !!hash && match;
}

/**
 * Lễ tân cấp (hoặc cấp lại) mã kích hoạt 8 chữ số, dùng một lần. CSDL chỉ lưu bản băm; mã gốc hiện đúng một lần cho lễ tân.
 * Cấp lại đồng thời xóa mật khẩu cũ và đẩy mọi phiên đang mở ra ngoài (trường hợp mất điện thoại).
 */
export async function issueActivationCode(memberId: number, now: Date = new Date(), client: Tx | typeof db = db) {
  const member = await client.member.findUnique({ where: { id: memberId }, include: { portalAccount: true } });
  assertBiz(member, "Không tìm thấy hội viên");
  assertBiz(member.status === "ACTIVE", "Hội viên đã ngừng hoạt động");
  assertBiz(member.portalAccount?.isActive !== false, "Tài khoản cổng đang khóa, mở khóa trước khi cấp mã");
  const code = String(randomInt(0, 100_000_000)).padStart(8, "0");
  const data = {
    passwordHash: null,
    activationHash: await bcrypt.hash(code, 10),
    activationExpiresAt: new Date(now.getTime() + (await getNumber("PORTAL_ACTIVATION_HOURS", now, client)) * 3_600_000),
  };
  await client.memberAccount.upsert({
    where: { memberId },
    create: { memberId, ...data },
    update: { ...data, sessionVersion: { increment: 1 } },
  });
  return { code, expiresAt: data.activationExpiresAt, memberCode: member.code };
}

/** Hội viên kích hoạt bằng mã lễ tân cấp và tự đặt mật khẩu. Trả null nếu mã sai/hết hạn (không nói rõ sai ở đâu). */
export async function activatePortal(keyword: string, code: string, password: string, now: Date = new Date()) {
  assertPortalPassword(password);
  const acc = await accountOf(keyword);
  const match = await bcrypt.compare(code.replace(/\D/g, ""), acc?.activationHash ?? DUMMY_HASH);
  if (!acc?.activationHash || !match || !acc.activationExpiresAt || acc.activationExpiresAt <= now) return null;
  // Cập nhật có điều kiện (BR-23): mã dùng một lần, hai yêu cầu cùng lúc chỉ một yêu cầu đặt được mật khẩu
  const r = await db.memberAccount.updateMany({
    where: { id: acc.id, activationHash: acc.activationHash, isActive: true },
    data: { passwordHash: await hashPortalPassword(password), activationHash: null, activationExpiresAt: null, lastLoginAt: now },
  });
  return r.count === 1 ? acc : null;
}

export async function verifyPortalLogin(keyword: string, password: string, now: Date = new Date()) {
  const acc = await accountOf(keyword);
  const match = await matchPortalPassword(password, acc?.passwordHash);
  if (!acc || !match) return null;
  await db.memberAccount.update({ where: { id: acc.id }, data: { lastLoginAt: now } });
  return acc;
}

/** Khóa/mở khóa cổng. Khóa thì phiên đang mở và mã QR vừa phát hết hiệu lực ngay. */
export async function setPortalActive(memberId: number, isActive: boolean) {
  const r = await db.memberAccount.updateMany({
    where: { memberId, isActive: !isActive },
    data: { isActive, sessionVersion: { increment: 1 } },
  });
  assertBiz(r.count === 1, "Trạng thái tài khoản cổng đã thay đổi, tải lại trang");
}

/** Tài khoản dùng được: chưa khóa và hội viên còn hoạt động. */
async function accountOf(keyword: string) {
  const member = await findMemberByKeyword(keyword);
  if (!member || member.status !== "ACTIVE") return null;
  const acc = await db.memberAccount.findUnique({ where: { memberId: member.id }, include: { member: true } });
  return acc?.isActive ? acc : null;
}
