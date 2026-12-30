"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { run, zId, type ActionState } from "@/lib/action";
import { addPaymentAction } from "../subscriptions/actions";

/** Lập phiếu thu từ trang Phiếu thu: cùng thao tác thu tiền của trang đăng ký, xong thì mở phiếu để in. */
export async function createReceiptAction(subscriptionId: number, prev: ActionState, fd: FormData): Promise<ActionState> {
  const bad = await run(async () => void zId("gói cần thu").parse(subscriptionId));
  if (bad.error) return bad;
  const res = await addPaymentAction(subscriptionId, prev, fd);
  if (res.error || !res.next) return res;
  revalidatePath("/payments");
  redirect(res.next.href);
}
