import { db } from "../db";
import { startOfDay, vnParts } from "../dates";
import { getNumber, getSetting } from "../settings";
import { assertBiz } from "./errors";

/** BR-13: tính số phút đi muộn so với giờ bắt đầu ca. */
export async function lateMinutesOf(checkIn: Date) {
  const [h, m] = (await getSetting("WORK_START_TIME", checkIn)).split(":").map(Number);
  const p = vnParts(checkIn);
  return Math.max(0, p.hour * 60 + p.minute - (h * 60 + m));
}

export async function saveAttendance(input: {
  employeeId: number;
  workDate: Date;
  status: string;
  checkIn: Date | null;
  checkOut: Date | null;
  note?: string | null;
}) {
  const workDate = startOfDay(input.workDate);
  let status = input.status;
  let lateMinutes = 0;
  if (status === "PRESENT" || status === "LATE") {
    assertBiz(input.checkIn, "Cần nhập giờ vào khi nhân viên có mặt");
    lateMinutes = await lateMinutesOf(input.checkIn);
    const grace = await getNumber("LATE_GRACE_MINUTES", input.checkIn);
    status = lateMinutes > grace ? "LATE" : "PRESENT";
  }
  if (input.checkIn && input.checkOut) assertBiz(input.checkOut > input.checkIn, "Giờ ra phải sau giờ vào");
  const data = {
    status,
    lateMinutes,
    checkIn: status === "PRESENT" || status === "LATE" ? input.checkIn : null,
    checkOut: status === "PRESENT" || status === "LATE" ? input.checkOut : null,
    note: input.note ?? null,
  };
  return db.attendance.upsert({
    where: { employeeId_workDate: { employeeId: input.employeeId, workDate } },
    create: { employeeId: input.employeeId, workDate, ...data },
    update: data,
  });
}
