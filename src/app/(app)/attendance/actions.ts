"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { formObject, run, zDate, zId, zOptText, type ActionState } from "@/lib/action";
import { parseDateInput, parseDateTimeInput } from "@/lib/dates";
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
    return a.status === "LATE" ? `Đã lưu: đi muộn ${a.lateMinutes} phút` : "Đã lưu chấm công";
  });
  revalidatePath("/attendance");
  return res;
}
