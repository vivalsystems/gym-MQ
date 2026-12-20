import { requireSession } from "@/lib/auth";
import { geminiConfigured } from "@/lib/assistant/gemini";
import { Card, PageHeader } from "@/components/ui";
import { ChatPanel } from "@/components/chat-panel";

/** SC22: Trợ lý ảo. Trả lời theo đúng quyền của người đang đăng nhập. */
export default async function AssistantPage() {
  await requireSession();
  const ai = geminiConfigured() && process.env.ASSISTANT_MODE !== "offline";
  return (
    <div>
      <PageHeader
        title="Trợ lý ảo"
        subtitle={ai ? "Chế độ AI (Gemini), tự chuyển sang offline khi mất kết nối" : "Chế độ offline: trả lời theo mẫu câu hỏi, không cần Internet"}
      />
      <Card>
        <ChatPanel />
      </Card>
    </div>
  );
}
