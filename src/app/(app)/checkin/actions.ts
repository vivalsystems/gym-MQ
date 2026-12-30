"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { logAction } from "@/lib/audit-log";
import { ACTION_ROLES } from "@/lib/permissions";
import { BusinessError } from "@/lib/services/errors";
import { checkIn, checkOut, findMemberByKeyword, type CheckInResult } from "@/lib/services/checkin";
import { QR_PATTERN } from "@/lib/services/qr-token";

export type CheckInState = { error?: string; next?: { label: string; href: string }; result?: CheckInResult; at?: number };

/** Bị từ chối thì chỉ chỗ xử lý: hồ sơ hội viên (có bước tiếp theo), hoặc tìm theo tên khi gõ tên thay vì mã. */
async function nextFor(keyword: string): Promise<CheckInState["next"]> {
  if (QR_PATTERN.test(keyword)) return undefined;
  const m = await findMemberByKeyword(keyword);
  return m ? { label: `Mở hồ sơ ${m.fullName}`, href: `/members/${m.id}` } : { label: `Tìm "${keyword.slice(0, 40)}" trong danh sách hội viên`, href: `/members?q=${encodeURIComponent(keyword.slice(0, 40))}` };
}

export async function checkInAction(_: CheckInState, fd: FormData): Promise<CheckInState> {
  const keyword = String(fd.get("keyword") ?? "").trim();
  try {
    const s = await requireRole(ACTION_ROLES.checkin);
    if (!keyword) return { error: "Nhập mã hội viên hoặc số điện thoại", at: Date.now() };
    const result = await checkIn(keyword);
    await logAction(s, "CHECKIN", "CheckIn", result.memberCode, `Check-in hội viên ${result.memberCode}${result.byQr ? " bằng mã QR" : ""}`);
    revalidatePath("/checkin");
    return { result, at: Date.now() };
  } catch (e) {
    if (e instanceof BusinessError) return { error: e.message, next: await nextFor(keyword), at: Date.now() };
    if (e instanceof Error && /quyền|đăng nhập/.test(e.message)) return { error: e.message, at: Date.now() };
    console.error(e);
    return { error: "Có lỗi hệ thống, vui lòng thử lại", at: Date.now() };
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
