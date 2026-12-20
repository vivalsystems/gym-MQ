"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { BusinessError } from "@/lib/services/errors";
import { checkIn, checkOut, type CheckInResult } from "@/lib/services/checkin";

export type CheckInState = { error?: string; result?: CheckInResult; at?: number };

export async function checkInAction(_: CheckInState, fd: FormData): Promise<CheckInState> {
  try {
    await requireRole(ACTION_ROLES.checkin);
    const keyword = String(fd.get("keyword") ?? "");
    if (!keyword.trim()) return { error: "Nhập mã hội viên hoặc số điện thoại", at: Date.now() };
    const result = await checkIn(keyword);
    revalidatePath("/checkin");
    return { result, at: Date.now() };
  } catch (e) {
    if (e instanceof BusinessError || e instanceof Error) return { error: e.message, at: Date.now() };
    return { error: "Có lỗi hệ thống", at: Date.now() };
  }
}

export async function checkOutAction(id: number) {
  await requireRole(ACTION_ROLES.checkin);
  await checkOut(id);
  revalidatePath("/checkin");
}
