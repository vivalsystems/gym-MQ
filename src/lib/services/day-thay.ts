import { db, type Tx } from "../db";
import { assertBiz } from "./errors";
import { lockRow, runTx } from "./concurrency";
import { trainerBusy } from "./schedule";

/**
 * BR-27: đổi HLV dạy thay cho một buổi lớp hoặc buổi PT (docs/adr/ADR-010).
 *
 * - Chỉ đổi buổi đang SCHEDULED và chưa bắt đầu: buổi đã dạy là dữ liệu lịch sử (hoa hồng, chấm công) không sửa.
 * - HLV mới phải là nhân viên vị trí TRAINER đang làm việc, khác HLV hiện tại, không trùng lịch (BR-09).
 * - Bắt buộc lý do. Lưu HLV được xếp ban đầu (originalTrainerId) qua mọi lần đổi; đổi về đúng HLV ban đầu thì xóa dấu dạy thay.
 * - Hoa hồng PT tính cho HLV ghi trên buổi (completePtSession dùng pt.trainerId), nên người dạy thay nhận hoa hồng buổi đó;
 *   gói PT (Subscription.trainerId) vẫn thuộc HLV phụ trách ban đầu.
 *
 * Khóa (BR-23, ADR-001): khóa chủ thể của buổi trước (buổi lớp; với PT là đăng ký, cùng thứ tự với createPtSession và
 * completePtSession), rồi khóa HLV mới. Hai người cùng gán một HLV vào hai buổi chồng giờ thì người sau phải chờ và thấy trùng lịch.
 */
export type SessionKind = "CLASS" | "PT";

export const SUBSTITUTE_REASON_MIN = 5;

export async function substituteTrainer(input: {
  kind: SessionKind;
  id: number;
  newTrainerId: number;
  reason: string;
  now?: Date;
}) {
  const reason = input.reason.trim();
  assertBiz(reason.length >= SUBSTITUTE_REASON_MIN, `Nhập lý do đổi HLV (ít nhất ${SUBSTITUTE_REASON_MIN} ký tự)`);
  const now = input.now ?? new Date();

  return runTx(async (tx) => {
    const s = await loadAndLock(tx, input.kind, input.id);
    assertBiz(s, "Không tìm thấy buổi");
    assertBiz(s.status === "SCHEDULED", "Chỉ đổi HLV cho buổi đang ở trạng thái đã lên lịch");
    assertBiz(s.startAt > now, "Buổi đã bắt đầu hoặc đã qua, không đổi HLV được");
    assertBiz(input.newTrainerId !== s.trainerId, "HLV mới trùng HLV hiện tại");

    await lockRow(tx, "employee", input.newTrainerId);
    const b = await tx.employee.findUnique({ where: { id: input.newTrainerId } });
    assertBiz(b && b.position === "TRAINER" && b.status === "ACTIVE", "Người dạy thay phải là HLV đang làm việc");
    const exclude = input.kind === "CLASS" ? { classId: s.id } : { ptId: s.id };
    assertBiz(!(await trainerBusy(tx, b.id, s.startAt, s.endAt, exclude)), `${b.fullName} đã có lịch trùng thời gian`);

    const original = s.originalTrainerId ?? s.trainerId;
    const backToOriginal = b.id === original;
    const data = {
      trainerId: b.id,
      originalTrainerId: backToOriginal ? null : original,
      substituteReason: backToOriginal ? null : reason,
    };
    // Cập nhật có điều kiện: buổi vẫn SCHEDULED và vẫn của HLV đã đọc (chặn ghi đè thao tác khác vừa xảy ra)
    const where = { id: s.id, status: "SCHEDULED", trainerId: s.trainerId };
    const r = input.kind === "CLASS"
      ? await tx.classSession.updateMany({ where, data })
      : await tx.ptSession.updateMany({ where, data });
    assertBiz(r.count === 1, "Buổi vừa được thay đổi bởi người khác, vui lòng tải lại");
    return { fromTrainerId: s.trainerId, toTrainerId: b.id, originalTrainerId: data.originalTrainerId, backToOriginal };
  });
}

async function loadAndLock(tx: Tx, kind: SessionKind, id: number) {
  if (kind === "CLASS") {
    await lockRow(tx, "classSession", id);
    const c = await tx.classSession.findUnique({ where: { id } });
    return c && { ...c };
  }
  const head = await tx.ptSession.findUnique({ where: { id }, select: { subscriptionId: true } });
  if (!head) return null;
  await lockRow(tx, "subscription", head.subscriptionId);
  const p = await tx.ptSession.findUnique({ where: { id } });
  return p && { ...p, endAt: new Date(p.startAt.getTime() + p.durationMin * 60_000) };
}

export type AffectedSession = {
  kind: SessionKind;
  id: number;
  title: string;
  startAt: Date;
  endAt: Date;
  /** HLV khác đang rảnh trong khung giờ của buổi */
  freeTrainers: { id: number; fullName: string }[];
};

/**
 * Tiện ích "HLV A nghỉ": liệt kê buổi chưa diễn ra của A trong [from, to) và HLV còn rảnh cho từng buổi.
 * Số truy vấn cố định (ADR-009): nạp một lần mọi lịch của các HLV trong khoảng rồi so khung giờ trong bộ nhớ.
 */
export async function affectedSessions(trainerId: number, from: Date, to: Date, now = new Date()): Promise<AffectedSession[]> {
  const start = from > now ? from : now;
  if (start >= to) return [];
  const [classes, pts, trainers] = await Promise.all([
    db.classSession.findMany({
      where: { trainerId, status: "SCHEDULED", startAt: { gte: start, lt: to } },
      include: { classType: true },
      orderBy: { startAt: "asc" },
    }),
    db.ptSession.findMany({
      where: { trainerId, status: "SCHEDULED", startAt: { gte: start, lt: to } },
      include: { member: true },
      orderBy: { startAt: "asc" },
    }),
    db.employee.findMany({
      where: { position: "TRAINER", status: "ACTIVE", id: { not: trainerId } },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
  ]);
  const list = [
    ...classes.map((c) => ({ kind: "CLASS" as const, id: c.id, title: `Lớp ${c.classType.name} · ${c.room}`, startAt: c.startAt, endAt: c.endAt })),
    ...pts.map((p) => ({
      kind: "PT" as const,
      id: p.id,
      title: `PT · ${p.member.fullName}`,
      startAt: p.startAt,
      endAt: new Date(p.startAt.getTime() + p.durationMin * 60_000),
    })),
  ].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  if (list.length === 0) return [];

  // Lịch bận của các HLV khác trong khoảng (PT không lưu giờ kết thúc: lùi 4 giờ như trainerBusy)
  const ids = trainers.map((t) => t.id);
  const lo = new Date(list[0].startAt.getTime() - 4 * 3600_000);
  const hi = list[list.length - 1].endAt;
  const [busyClasses, busyPts] = await Promise.all([
    db.classSession.findMany({
      where: { trainerId: { in: ids }, status: { not: "CANCELLED" }, startAt: { lt: hi }, endAt: { gt: lo } },
      select: { trainerId: true, startAt: true, endAt: true },
    }),
    db.ptSession.findMany({
      where: { trainerId: { in: ids }, status: { in: ["SCHEDULED", "DONE"] }, startAt: { gte: lo, lt: hi } },
      select: { trainerId: true, startAt: true, durationMin: true },
    }),
  ]);
  const busy = new Map<number, { s: number; e: number }[]>();
  const push = (id: number, s: Date, e: Date) => {
    const arr = busy.get(id) ?? [];
    arr.push({ s: s.getTime(), e: e.getTime() });
    busy.set(id, arr);
  };
  busyClasses.forEach((c) => push(c.trainerId, c.startAt, c.endAt));
  busyPts.forEach((p) => push(p.trainerId, p.startAt, new Date(p.startAt.getTime() + p.durationMin * 60_000)));

  return list.map((x) => ({
    ...x,
    freeTrainers: trainers.filter((t) => !(busy.get(t.id) ?? []).some((b) => b.s < x.endAt.getTime() && b.e > x.startAt.getTime())),
  }));
}
