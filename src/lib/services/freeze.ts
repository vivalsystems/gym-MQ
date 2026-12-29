import { addDays, diffDays, startOfDay, today } from "../dates";
import { getNumber } from "../settings";
import { assertBiz } from "./errors";
import { syncSubscriptionStatuses } from "./subscription";
import { lockRow, runTx } from "./concurrency";
import { reapplyPatternTx } from "./pt-schedule";

/**
 * BR-18: bảo lưu gói. Kỳ bảo lưu [fromDate, toDate] tính cả hai đầu; ngày kết thúc gói lùi thêm đúng số ngày bảo lưu.
 * Ràng buộc (tham số GYM-TK-06): mỗi lần từ FREEZE_MIN_DAYS ngày; tổng số ngày mỗi đăng ký <= FREEZE_MAX_DAYS;
 * số lần mỗi đăng ký <= FREEZE_MAX_TIMES; bắt đầu từ hôm nay trở đi và trong thời hạn gói; không chồng kỳ khác;
 * gói PT không còn buổi PT đã lên lịch trong kỳ bảo lưu. Gói có lịch PT cố định (BR-33) thì các buổi trong kỳ tự dời ra sau.
 */
export async function createFreeze(input: { subscriptionId: number; fromDate: Date; days: number; reason: string; createdById: number | null }) {
  const from = startOfDay(input.fromDate);
  const days = input.days;
  assertBiz(Number.isInteger(days) && days > 0, "Số ngày bảo lưu phải là số nguyên dương");
  assertBiz(input.reason.trim().length >= 3, "Nhập lý do bảo lưu");

  return runTx(async (tx) => {
    // BR-23: hai yêu cầu bảo lưu đồng thời không được cùng vượt số lần/số ngày tối đa
    await lockRow(tx, "subscription", input.subscriptionId);
    const sub = await tx.subscription.findUnique({ where: { id: input.subscriptionId }, include: { freezes: true } });
    assertBiz(sub, "Không tìm thấy đăng ký");
    assertBiz(sub.status === "ACTIVE" || sub.status === "FROZEN", "Chỉ bảo lưu được đăng ký đang hiệu lực");
    assertBiz(from >= today(), "Ngày bắt đầu bảo lưu không được ở quá khứ");
    assertBiz(from >= sub.startDate && from <= sub.endDate, "Ngày bắt đầu bảo lưu phải nằm trong thời hạn gói");

    const [minDays, maxDays, maxTimes] = await Promise.all([
      getNumber("FREEZE_MIN_DAYS", from, tx),
      getNumber("FREEZE_MAX_DAYS", from, tx),
      getNumber("FREEZE_MAX_TIMES", from, tx),
    ]);
    const used = sub.freezes.filter((f) => f.status !== "CANCELLED");
    assertBiz(days >= minDays, `Mỗi lần bảo lưu tối thiểu ${minDays} ngày`);
    assertBiz(used.length < maxTimes, `Mỗi đăng ký bảo lưu tối đa ${maxTimes} lần`);
    const usedDays = used.reduce((s, f) => s + f.days, 0);
    assertBiz(usedDays + days <= maxDays, `Tổng số ngày bảo lưu tối đa ${maxDays} ngày (đã dùng ${usedDays})`);

    const to = addDays(from, days - 1);
    assertBiz(!used.some((f) => f.fromDate <= to && f.toDate >= from), "Trùng với một kỳ bảo lưu khác");
    const f = await tx.subscriptionFreeze.create({
      data: { subscriptionId: sub.id, fromDate: from, toDate: to, days, reason: input.reason.trim(), createdById: input.createdById },
    });
    await tx.subscription.update({ where: { id: sub.id }, data: { endDate: addDays(sub.endDate, days) } });
    await syncSubscriptionStatuses(tx);
    await reapplyPatternTx(tx, sub.id, from);
    // Lỗi ở đây hủy cả transaction, kỳ bảo lưu vừa tạo không được ghi
    const ptInside = await tx.ptSession.count({
      where: { subscriptionId: sub.id, status: "SCHEDULED", startAt: { gte: from, lt: addDays(to, 1) } },
    });
    assertBiz(ptInside === 0, "Còn buổi PT đã lên lịch trong kỳ bảo lưu, cần hủy hoặc dời trước");
    return f;
  });
}

/**
 * Kết thúc bảo lưu (hội viên quay lại sớm) hoặc hủy kỳ bảo lưu chưa bắt đầu.
 * - Chưa bắt đầu: hủy (CANCELLED), trả lại toàn bộ số ngày.
 * - Đang diễn ra: ENDED_EARLY, toDate = hôm qua, trả lại số ngày chưa dùng.
 */
export async function endFreeze(freezeId: number) {
  return runTx(async (tx) => {
    const head = await tx.subscriptionFreeze.findUnique({ where: { id: freezeId }, select: { subscriptionId: true } });
    assertBiz(head, "Kỳ bảo lưu không còn hiệu lực");
    await lockRow(tx, "subscription", head.subscriptionId);
    const f = await tx.subscriptionFreeze.findUnique({ where: { id: freezeId }, include: { subscription: true } });
    assertBiz(f && f.status === "ACTIVE", "Kỳ bảo lưu không còn hiệu lực");
    const t = today();
    assertBiz(f.toDate >= t, "Kỳ bảo lưu đã kết thúc");
    let refund: number;
    if (f.fromDate >= t) {
      refund = f.days;
      await tx.subscriptionFreeze.update({ where: { id: f.id }, data: { status: "CANCELLED" } });
    } else {
      const usedDays = diffDays(f.fromDate, t); // từ fromDate đến hôm qua
      refund = f.days - usedDays;
      await tx.subscriptionFreeze.update({
        where: { id: f.id },
        data: { status: "ENDED_EARLY", toDate: addDays(t, -1), days: usedDays },
      });
    }
    await tx.subscription.update({ where: { id: f.subscriptionId }, data: { endDate: addDays(f.subscription.endDate, -refund) } });
    await syncSubscriptionStatuses(tx);
    await reapplyPatternTx(tx, f.subscriptionId, t);
    return refund;
  });
}
