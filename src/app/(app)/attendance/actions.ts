"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zDate, zId, zOptText, type ActionState } from "@/lib/action";
import { parseDateInput, parseDateTimeInput } from "@/lib/dates";
import { ATTENDANCE_LABEL } from "@/lib/constants";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { saveAttendance } from "@/lib/services/attendance";

const schema = z.object({
  employeeId: zId("nhân viên"),
  workDate: zDate("ngày"),
  status: z.enum(["PRESENT", "ABSENT", "LEAVE"]),
  checkIn: zOptText,
  checkOut: zOptText,
  note: zOptText,
});

export async function saveAttendanceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireRole(ACTION_ROLES.attendanceWrite);
    const d = schema.parse(formObject(fd));
    const t = (hm: string | null) => (hm ? parseDateTimeInput(`${d.workDate}T${hm}`) : null);
    const a = await saveAttendance({ ...d, workDate: parseDateInput(d.workDate), checkIn: t(d.checkIn), checkOut: t(d.checkOut) });
    const e = await db.employee.findUniqueOrThrow({ where: { id: a.employeeId }, select: { fullName: true } });
    return `Đã lưu chấm công ${e.fullName} ngày ${fmtDate(a.workDate)}: ${ATTENDANCE_LABEL[a.status].toLowerCase()}${a.status === "LATE" ? ` ${a.lateMinutes} phút` : ""}`;
  });
  revalidatePath("/attendance");
  return res;
}
