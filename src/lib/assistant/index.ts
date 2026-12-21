import { answerOffline, hasPersonalData, isMemberIntent, normalize } from "./offline";
import { answerGemini, geminiConfigured, type ChatTurn } from "./gemini";
import { PRIVATE_MARK } from "./tools";

export type AssistantReply = { text: string; mode: "ai" | "offline" | "local"; note?: string };

/**
 * Bỏ khỏi lịch sử mọi lượt có dữ liệu cá nhân (mã HV, số điện thoại, câu trả lời tra cứu gói)
 * trước khi gửi sang Gemini.
 */
export function publicHistory(history: ChatTurn[]): ChatTurn[] {
  return history.filter((t) => !hasPersonalData(t.text) && !t.text.includes(PRIVATE_MARK));
}

/**
 * Chọn chế độ trả lời cho khách:
 *  - Câu có mã hội viên/số điện thoại hoặc hỏi về gói của chính mình: luôn xử lý cục bộ ("local"), không gọi AI.
 *  - Câu hỏi chung: có GEMINI_API_KEY (và ASSISTANT_MODE khác "offline") thì dùng Gemini, lỗi thì quay về offline.
 */
export async function ask(history: ChatTurn[], question: string): Promise<AssistantReply> {
  if (hasPersonalData(question) || isMemberIntent(normalize(question))) {
    return { text: await answerOffline(question), mode: "local" };
  }
  if (geminiConfigured() && process.env.ASSISTANT_MODE !== "offline") {
    try {
      return { text: await answerGemini(publicHistory(history), question), mode: "ai" };
    } catch (e) {
      console.warn("[tu-van] Gemini lỗi, chuyển sang offline:", e instanceof Error ? e.message : e);
      return { text: await answerOffline(question), mode: "offline", note: "Không kết nối được AI, đang trả lời ở chế độ offline." };
    }
  }
  return { text: await answerOffline(question), mode: "offline" };
}
