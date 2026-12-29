"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zDate, zId, zText, type ActionState, oneOf } from "@/lib/action";
import { parseDateTimeInput } from "@/lib/dates";
import { assertBiz } from "@/lib/services/errors";
import { bookClass, createClassSession, setBookingStatus } from "@/lib/services/schedule";

const schema = z.object({
  classTypeId: zId("loại lớp"),
  trainerId: zId("huấn luyện viên"),
  room: zText("phòng"),
  date: zDate("ngày"),
  start: z.string().regex(/^\d{2}:\d{2}$/, "Nhập giờ bắt đầu"),
  durationMin: z.coerce.number({ message: "Thời lượng phải là số phút" }).int("Thời lượng phải là số nguyên").positive("Thời lượng phải lớn hơn 0"),
  capacity: z.coerce.number({ message: "Sức chứa phải là số" }).int("Sức chứa phải là số nguyên").positive("Sức chứa phải lớn hơn 0"),
});

export async function createClassAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.classWrite);
    const d = schema.parse(formObject(fd));
    const startAt = parseDateTimeInput(`${d.date}T${d.start}`);
    await createClassSession({
      classTypeId: d.classTypeId,
      trainerId: d.trainerId,
      room: d.room,
      startAt,
      endAt: new Date(startAt.getTime() + d.durationMin * 60_000),
      capacity: d.capacity,
    });
    return "Đã tạo buổi lớp";
  });
  revalidatePath("/classes");
  return res;
}

export async function bookClassAction(sessionId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.bookingWrite);
    const memberId = Number(fd.get("memberId"));
    assertBiz(memberId > 0, "Chọn hội viên");
    await bookClass(sessionId, memberId);
    return "Đã đặt chỗ";
  });
  revalidatePath(`/classes/${sessionId}`);
  return res;
}

export async function bookingStatusAction(bookingId: number, sessionId: number, status: "ATTENDED" | "NO_SHOW" | "CANCELLED") {
  const s = await requireRole(ACTION_ROLES.classAttendance);
  status = oneOf(status, ["ATTENDED", "NO_SHOW", "CANCELLED"] as const);
  if (s.role === "TRAINER") {
    const cls = await db.classSession.findUnique({ where: { id: sessionId } });
    if (cls?.trainerId !== s.employeeId) throw new Error("Bạn chỉ điểm danh lớp của mình");
  }
  // Kiểm tra lượt đặt chỗ thuộc đúng buổi lớp đã kiểm quyền (chặn ghép bookingId của lớp khác)
  await setBookingStatus(bookingId, status, sessionId);
  revalidatePath(`/classes/${sessionId}`);
}

export async function finishClassAction(sessionId: number, status: "DONE" | "CANCELLED") {
  const s = await requireRole(ACTION_ROLES.classAttendance);
  status = oneOf(status, ["DONE", "CANCELLED"] as const);
  if (s.role === "TRAINER") {
    const cls = await db.classSession.findUnique({ where: { id: sessionId } });
    if (cls?.trainerId !== s.employeeId) throw new Error("Bạn chỉ kết thúc hoặc hủy lớp của mình");
  }
  await db.classSession.update({ where: { id: sessionId }, data: { status } });
  revalidatePath(`/classes/${sessionId}`);
}
