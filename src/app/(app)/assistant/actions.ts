"use server";

import { requireSession } from "@/lib/auth";
import { ask, type AssistantReply } from "@/lib/assistant";
import type { ChatTurn } from "@/lib/assistant/gemini";

/** Hỏi trợ lý ảo. Quyền xem dữ liệu được kiểm tra trong từng hàm tra cứu theo vai trò của người hỏi. */
export async function askAssistant(history: ChatTurn[], question: string): Promise<AssistantReply> {
  const s = await requireSession();
  const q = question.trim().slice(0, 500);
  if (!q) return { text: "Bạn muốn hỏi gì ạ?", mode: "offline" };
  const safeHistory = (Array.isArray(history) ? history : [])
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-8)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 2000) }));
  try {
    return await ask({ role: s.role, employeeId: s.employeeId, fullName: s.fullName }, safeHistory, q);
  } catch (e) {
    console.error("[tro-ly]", e);
    return { text: "Xin lỗi, trợ lý đang gặp lỗi. Bạn thử lại sau nhé.", mode: "offline" };
  }
}
