/**
 * Chế độ AI: gọi Gemini API (REST generateContent) với function calling.
 * Mô hình chỉ được gọi các hàm thông tin CÔNG KHAI (gói tập, lịch lớp, giờ mở cửa, cách đăng ký).
 * Không có hàm nào trả dữ liệu cá nhân hội viên; câu hỏi có mã HV/số điện thoại bị chặn từ index.ts.
 * Cấu hình (.env): GEMINI_API_KEY, GEMINI_MODEL (mặc định gemini-3.5-flash).
 */
import { today } from "../dates";
import { fmtDate } from "../format";
import { parseDay, normalize } from "./offline";
import * as T from "./tools";

export type ChatTurn = { role: "user" | "assistant"; text: string };

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> }; functionResponse?: unknown; [k: string]: unknown };
type Content = { role: "user" | "model"; parts: Part[] };

const FUNCTIONS = [
  { name: "danh_sach_goi_tap", description: "Danh sách gói tập đang bán, giá, số buổi PT, thời hạn sử dụng." },
  { name: "lich_lop", description: "Lịch lớp nhóm của một ngày và số chỗ còn trống.", parameters: { type: "object", properties: { ngay: { type: "string", description: "Ngày dạng dd/mm/yyyy, hoặc 'hôm nay', 'ngày mai', 'thứ 7'" } } } },
  { name: "thong_tin_phong_tap", description: "Tên, địa chỉ, giờ mở cửa, hotline của phòng tập." },
  { name: "cach_dang_ky", description: "Thủ tục đăng ký trở thành hội viên." },
];

async function callTool(name: string, args: Record<string, unknown> = {}): Promise<string> {
  switch (name) {
    case "danh_sach_goi_tap": return (await T.packageList()).text;
    case "lich_lop": return (await T.classSchedule(parseDay(normalize(String(args.ngay ?? ""))))).text;
    case "thong_tin_phong_tap": return (await T.gymInfo()).text;
    case "cach_dang_ky": return (await T.howToRegister()).text;
    default: return `Không có hàm ${name}`;
  }
}

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function answerGemini(history: ChatTurn[], question: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const system =
    `Bạn là trợ lý tư vấn khách hàng của một phòng gym, trò chuyện với khách đến tìm hiểu hoặc hội viên. Hôm nay là ${fmtDate(today())}. ` +
    "Trả lời bằng tiếng Việt, lịch sự, xưng 'tôi' và gọi khách là 'anh/chị', ngắn gọn; số tiền dạng 1.000.000 đ, ngày dd/mm/yyyy. " +
    "Chỉ dùng dữ liệu lấy từ các hàm được cung cấp; không bịa giá, khuyến mãi hay lịch. " +
    "Nếu khách muốn xem gói, hạn hoặc số buổi còn lại của chính họ, hướng dẫn họ nhập mã hội viên và số điện thoại trong một tin nhắn; " +
    "không tự hỏi thêm thông tin cá nhân nào khác. Câu hỏi ngoài phạm vi phòng gym thì lịch sự từ chối.";

  const contents: Content[] = history.slice(-8).map((h) => ({ role: h.role === "user" ? "user" : "model", parts: [{ text: h.text }] }));
  contents.push({ role: "user", parts: [{ text: question }] });

  for (let step = 0; step < 4; step++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: [{ functionDeclarations: FUNCTIONS }],
        generationConfig: { temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = (await res.json()) as { candidates?: { content?: Content }[] };
    const content = json.candidates?.[0]?.content;
    if (!content?.parts?.length) throw new Error("Gemini không trả về nội dung");
    const calls = content.parts.filter((p) => p.functionCall);
    if (calls.length === 0) return content.parts.map((p) => p.text ?? "").join("").trim();
    // Giữ nguyên nội dung mô hình trả về (kể cả chữ ký suy luận) rồi gửi kết quả hàm
    contents.push({ role: "model", parts: content.parts });
    const responses: Part[] = [];
    for (const c of calls) {
      const out = await callTool(c.functionCall!.name, c.functionCall!.args);
      responses.push({ functionResponse: { name: c.functionCall!.name, response: { ket_qua: out } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  throw new Error("Gemini gọi hàm quá nhiều lần");
}
