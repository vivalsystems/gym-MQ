import { answerOffline } from "./offline";
import { answerGemini, geminiConfigured, type ChatTurn } from "./gemini";
import type { Asker } from "./tools";

export type AssistantReply = { text: string; mode: "ai" | "offline"; note?: string };

/** Chọn chế độ: có GEMINI_API_KEY (và ASSISTANT_MODE khác "offline") thì dùng Gemini, lỗi thì tự quay về offline. */
export async function ask(asker: Asker, history: ChatTurn[], question: string): Promise<AssistantReply> {
  if (geminiConfigured() && process.env.ASSISTANT_MODE !== "offline") {
    try {
      return { text: await answerGemini(asker, history, question), mode: "ai" };
    } catch (e) {
      console.warn("[tro-ly] Gemini lỗi, chuyển sang offline:", e instanceof Error ? e.message : e);
      return { text: await answerOffline(asker, question), mode: "offline", note: "Không kết nối được AI, đang trả lời ở chế độ offline." };
    }
  }
  return { text: await answerOffline(asker, question), mode: "offline" };
}
