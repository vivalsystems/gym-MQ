"use server";

import { ask, type AssistantReply } from "@/lib/assistant";
import type { ChatTurn } from "@/lib/assistant/gemini";
import { hasPersonalData } from "@/lib/assistant/offline";
import { clientIp } from "@/lib/client-ip";
import { hit } from "@/lib/rate-limit";

/** Khách hỏi chatbot tư vấn. Không cần đăng nhập; giới hạn tần suất theo IP. */
export async function askConsultant(history: ChatTurn[], question: string): Promise<AssistantReply> {
  const q = String(question ?? "").trim().slice(0, 500);
  if (!q) return { text: "Anh/chị muốn hỏi gì ạ?", mode: "offline" };
  const ip = await clientIp();
  if (!hit(`q:${ip}`, 20, 60_000)) return { text: "Anh/chị hỏi hơi nhanh, vui lòng thử lại sau ít phút.", mode: "offline" };
  // Tra cứu gói bằng mã HV + số điện thoại: tối đa 5 lần mỗi 15 phút để chống dò thông tin
  if (hasPersonalData(q) && !hit(`lookup:${ip}`, 5, 15 * 60_000)) {
    return { text: "Anh/chị đã tra cứu quá số lần cho phép. Vui lòng thử lại sau 15 phút hoặc liên hệ lễ tân.", mode: "local" };
  }
  const safeHistory = (Array.isArray(history) ? history : [])
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-8)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 2000) }));
  try {
    return await ask(safeHistory, q);
  } catch (e) {
    console.error("[tu-van]", e);
    return { text: "Xin lỗi, hệ thống đang bận. Anh/chị thử lại sau nhé.", mode: "offline" };
  }
}
