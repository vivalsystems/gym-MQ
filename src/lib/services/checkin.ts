import { db, type Tx } from "../db";
import { addDays, diffDays, startOfDay, toDateInput } from "../dates";
import { coversClass } from "../package-access";
import { normalizePhone } from "../phone";
import { getNumber } from "../settings";
import { assertBiz } from "./errors";
import { paidAmount, syncSubscriptionStatuses } from "./subscription";
import { QR_PATTERN, verifyQr } from "./qr-token";
import { isUniqueViolation, lockRow, runTx } from "./concurrency";

/** BR-07: mọi đăng ký dùng được tại ngày `at` (còn hạn, không bảo lưu, gói PT còn buổi), gói có tập tự do trước, rồi hạn xa nhất. */
export async function usableSubscriptions(memberId: number, at: Date, client: Tx | typeof db = db) {
  const day = startOfDay(at);
  const found = await client.subscription.findMany({
    where: {
      memberId,
      status: { in: ["ACTIVE", "FROZEN"] },
      startDate: { lte: day },
      endDate: { gte: day },
      // Không tính đăng ký đang bảo lưu vào ngày này (BR-18)
      freezes: { none: { status: { not: "CANCELLED" }, fromDate: { lte: day }, toDate: { gte: day } } },
    },
    include: { package: true },
    orderBy: { endDate: "desc" },
  });
  const subs = found.filter((s) => s.packageType === "MEMBERSHIP" || (s.sessionsTotal ?? 0) > s.sessionsUsed);
  return [...subs.filter((s) => s.gymAccess), ...subs.filter((s) => !s.gymAccess)];
}

/**
 * BR-07: đăng ký cho phép vào phòng tập tại ngày `at`: ưu tiên gói có tập tự do, rồi hạn xa nhất.
 * Có `classTypeId` thì chỉ xét gói cho học loại lớp đó (BR-10, BR-38).
 */
export async function findAccessSubscription(memberId: number, at: Date, client: Tx | typeof db = db, classTypeId?: number) {
  const subs = await usableSubscriptions(memberId, at, client);
  return subs.find((s) => classTypeId === undefined || coversClass(s, classTypeId)) ?? null;
}

export async function findMemberByKeyword(keyword: string) {
  const k = keyword.replace(/\s/g, "");
  return db.member.findFirst({
    where: { OR: [{ code: k.toUpperCase() }, { phone: normalizePhone(k) }] },
  });
}

/** BR-31: hội viên của mã QR. Mã đúng chữ ký, còn hạn, và tài khoản cổng chưa bị khóa. */
async function findMemberByQr(token: string, at: Date) {
  const member = await db.member.findUnique({ where: { id: verifyQr(token, at) }, include: { portalAccount: { select: { isActive: true } } } });
  assertBiz(member?.portalAccount?.isActive, "Tài khoản cổng hội viên đã khóa, mã QR không dùng được");
  return member;
}

export type CheckInResult = {
  byQr: boolean;
  checkInId: number;
  memberId: number;
  subscriptionId: number;
  /** Còn nợ của gói đang dùng, 0 nếu đã thu đủ. */
  debt: number;
  /** Đã tới ngưỡng nhắc gia hạn (BR-06). */
  expiring: boolean;
  memberName: string;
  memberCode: string;
  packageName: string;
  endDate: Date;
  ptRemaining: number | null;
  warnings: string[];
};

/**
 * UC07: check-in theo mã hội viên, số điện thoại hoặc mã QR trên cổng hội viên. BR-07, BR-08, BR-23, BR-31
 * Hai lớp bảo vệ chống check-in trùng khi hai lễ tân quét cùng lúc:
 * 1. Khóa dòng hội viên trong transaction (tuần tự hóa theo hội viên).
 * 2. UNIQUE(memberId, openDay) ở CSDL: dù code có sơ hở, CSDL vẫn từ chối lượt mở thứ hai trong ngày.
 */
export async function checkIn(keyword: string, at: Date = new Date()): Promise<CheckInResult> {
  await syncSubscriptionStatuses();
  const byQr = QR_PATTERN.test(keyword.trim());
  const member = byQr ? await findMemberByQr(keyword.trim(), at) : await findMemberByKeyword(keyword);
  assertBiz(member, "Không tìm thấy hội viên với mã/số điện thoại này");
  assertBiz(member.status === "ACTIVE", "Hội viên đã ngừng hoạt động");
  const day = startOfDay(at);
  const dup = `${member.fullName} đã check-in lúc trước và chưa check-out`;

  let created: { ci: { id: number }; sub: NonNullable<Awaited<ReturnType<typeof findAccessSubscription>>> };
  try {
    created = await runTx(async (tx) => {
      await lockRow(tx, "member", member.id);
      const sub = await findAccessSubscription(member.id, at, tx);
      if (!sub) {
        const frozen = await tx.subscription.findFirst({ where: { memberId: member.id, status: "FROZEN" } });
        assertBiz(!frozen, `${member.fullName} đang bảo lưu gói ${frozen?.code}. Kết thúc bảo lưu trước khi vào tập.`);
      }
      assertBiz(sub, `${member.fullName} không có gói tập còn hiệu lực. Vui lòng gia hạn.`);

      const open = await tx.checkIn.findFirst({
        where: { memberId: member.id, checkOutAt: null, checkInAt: { gte: day, lt: addDays(day, 1) } },
      });
      assertBiz(!open, dup);

      const ci = await tx.checkIn.create({
        data: { memberId: member.id, subscriptionId: sub.id, checkInAt: at, openDay: toDateInput(day) },
      });
      return { ci, sub };
    });
  } catch (e) {
    assertBiz(!isUniqueViolation(e, "openDay"), dup);
    throw e;
  }
  const { ci, sub } = created;

  const warnings: string[] = [];
  if (!sub.gymAccess) warnings.push("Gói chỉ gồm lớp nhóm, không gồm tập tự do"); // BR-38
  const debt = sub.finalAmount - (await paidAmount(sub.id));
  if (debt > 0) warnings.push(`Còn nợ ${debt.toLocaleString("vi-VN")} đ`);
  const warnDays = await getNumber("EXPIRY_WARNING_DAYS", at);
  const left = diffDays(at, sub.endDate);
  if (left <= warnDays) warnings.push(`Gói còn ${left} ngày là hết hạn`);
  const ptRemaining = sub.sessionsTotal ? sub.sessionsTotal - sub.sessionsUsed : null;
  if (ptRemaining !== null && ptRemaining <= 2) warnings.push(`Còn ${ptRemaining} buổi PT`);

  return {
    byQr,
    checkInId: ci.id,
    memberId: member.id,
    subscriptionId: sub.id,
    debt: Math.max(0, debt),
    expiring: left <= warnDays,
    memberName: member.fullName,
    memberCode: member.code,
    packageName: sub.packageName,
    endDate: sub.endDate,
    ptRemaining,
    warnings,
  };
}

/** Check-out: cập nhật có điều kiện (chỉ lượt còn mở), bấm hai lần không ghi đè giờ ra. BR-23 */
export async function checkOut(checkInId: number, at: Date = new Date()) {
  const r = await db.checkIn.updateMany({ where: { id: checkInId, checkOutAt: null }, data: { checkOutAt: at, openDay: null } });
  assertBiz(r.count === 1, "Lượt này đã check-out trước đó");
}
