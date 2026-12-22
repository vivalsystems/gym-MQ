"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { BusinessError } from "@/lib/services/errors";
import { checkIn, checkOut, type CheckInResult } from "@/lib/services/checkin";

export type CheckInState = { error?: string; result?: CheckInResult; at?: number };

export async function checkInAction(_: CheckInState, fd: FormData): Promise<CheckInState> {
  try {
    const s = await requireRole(ACTION_ROLES.checkin);
    const keyword = String(fd.get("keyword") ?? "");
    if (!keyword.trim()) return { error: "Nhập mã hội viên hoặc số điện thoại", at: Date.now() };
    const result = await checkIn(keyword);
    await logAction(s, "CHECKIN", "CheckIn", result.memberCode, `Check-in hội viên ${result.memberCode}${result.byQr ? " bằng mã QR" : ""}`);
    revalidatePath("/checkin");
    return { result, at: Date.now() };
  } catch (e) {
    if (e instanceof BusinessError || e instanceof Error) return { error: e.message, at: Date.now() };
    return { error: "Có lỗi hệ thống", at: Date.now() };
  }
}

export async function checkOutAction(id: number) {
  const s = await requireRole(ACTION_ROLES.checkin);
  try {
    await checkOut(id);
  } catch (e) {
    // Bấm check-out hai lần / hai lễ tân cùng bấm: lượt đã đóng, không ghi nhật ký lần hai
    if (e instanceof BusinessError) return;
    throw e;
  }
  await logAction(s, "CHECKOUT", "CheckIn", id, `Check-out lượt #${id}`);
  revalidatePath("/checkin");
}
