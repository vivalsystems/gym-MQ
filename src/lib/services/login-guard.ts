import { db } from "../db";
import { getNumber } from "../settings";

/**
 * BR-26: chống dò mật khẩu (docs/adr/ADR-007-chong-do-mat-khau.md).
 * Đếm lần đăng nhập sai từ chính nhật ký thao tác (AuditLog, BR-19), không cần bảng mới:
 * - theo cặp (tài khoản, IP): sai >= LOGIN_MAX_FAILS lần trong LOGIN_LOCK_MINUTES phút, kể từ lần đăng nhập đúng gần nhất -> tạm khóa;
 * - theo IP (mọi tài khoản): sai >= LOGIN_MAX_FAILS_PER_IP lần -> tạm khóa IP (chống thử một mật khẩu trên nhiều tài khoản).
 * Không khóa theo tài khoản đơn thuần, vì như vậy kẻ xấu cố ý gõ sai là khóa được tài khoản của lễ tân thật (từ chối dịch vụ).
 * Tham số lấy từ bảng Setting (GYM-TK-06), không hardcode.
 */
export async function loginBlocked(
  username: string,
  ip: string | null,
  now: Date = new Date(),
  /** Cổng hội viên đếm riêng (BR-28): hội viên gõ sai trên wifi phòng tập không làm khóa IP của máy lễ tân. */
  entity: "User" | "MemberAccount" = "User",
) {
  const [maxFails, maxPerIp, lockMin] = await Promise.all([
    getNumber("LOGIN_MAX_FAILS", now),
    getNumber("LOGIN_MAX_FAILS_PER_IP", now),
    getNumber("LOGIN_LOCK_MINUTES", now),
  ]);
  const windowStart = new Date(now.getTime() - lockMin * 60_000);
  const name = username.slice(0, 50);
  const lastOk = await db.auditLog.findFirst({
    where: { action: "LOGIN", entity, entityId: name, at: { gte: windowStart } },
    orderBy: { at: "desc" },
    select: { at: true },
  });
  const since = lastOk && lastOk.at > windowStart ? lastOk.at : windowStart;
  const ipCond = ip ? { ip } : { ip: null };
  const [byAccount, byIp] = await Promise.all([
    db.auditLog.count({ where: { action: "LOGIN_FAIL", entity, entityId: name, at: { gt: since }, ...ipCond } }),
    ip ? db.auditLog.count({ where: { action: "LOGIN_FAIL", entity, ip, at: { gt: windowStart } } }) : Promise.resolve(0),
  ]);
  if (byAccount >= maxFails || byIp >= maxPerIp) return { blocked: true as const, minutes: lockMin };
  return { blocked: false as const, minutes: lockMin };
}
