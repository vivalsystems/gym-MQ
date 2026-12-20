/**
 * Chế độ AI: gọi Gemini API (REST generateContent) với function calling.
 * Mô hình chỉ được gọi các hàm tra cứu trong tools.ts (đã lọc theo vai trò), không truy cập CSDL trực tiếp.
 * Cấu hình (.env): GEMINI_API_KEY, GEMINI_MODEL (mặc định gemini-3.5-flash).
 */
import { today } from "../dates";
import { fmtDate } from "../format";
import { ROLE_LABEL } from "../constants";
import { parseDay, parsePeriod, normalize } from "./offline";
import * as T from "./tools";

export type ChatTurn = { role: "user" | "assistant"; text: string };

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> }; functionResponse?: unknown; [k: string]: unknown };
type Content = { role: "user" | "model"; parts: Part[] };

const str = { type: "string" } as const;
const FUNCTIONS = [
  { name: "tra_cuu_hoi_vien", description: "Tra cứu hội viên theo mã (HV0001), số điện thoại hoặc tên: gói hiện tại, hạn, buổi PT còn lại, công nợ.", parameters: { type: "object", properties: { tu_khoa: str }, required: ["tu_khoa"] } },
  { name: "danh_sach_goi_tap", description: "Danh sách gói tập đang bán và giá." },
  { name: "lich_lop", description: "Lịch lớp nhóm của một ngày.", parameters: { type: "object", properties: { ngay: { type: "string", description: "Ngày dạng dd/mm/yyyy, hoặc 'hôm nay', 'ngày mai'" } } } },
  { name: "lich_pt", description: "Các buổi PT 1-1 đã lên lịch trong một ngày (HLV chỉ thấy buổi của mình).", parameters: { type: "object", properties: { ngay: str } } },
  { name: "doanh_thu_thang", description: "Doanh thu thực thu của một tháng, so với tháng trước. Chỉ Quản lý, Kế toán.", parameters: { type: "object", properties: { thang: { type: "string", description: "Dạng 'tháng 11/2026', 'tháng này', 'tháng trước'" } } } },
  { name: "cong_no", description: "Tổng công nợ hội viên và 5 khoản nợ lớn nhất." },
  { name: "goi_sap_het_han", description: "Danh sách gói sắp hết hạn (nhân viên kinh doanh chỉ thấy khách của mình)." },
  { name: "hoa_hong_cua_toi", description: "Hoa hồng của chính người đang hỏi trong một tháng.", parameters: { type: "object", properties: { thang: str } } },
  { name: "tinh_hinh_hom_nay", description: "Số lượt check-in, số người đang có mặt, tiền thu trong ngày." },
  { name: "huong_dan", description: "Hướng dẫn thao tác trên phần mềm.", parameters: { type: "object", properties: { chu_de: { type: "string", enum: T.HOW_TO_TOPICS } }, required: ["chu_de"] } },
];

async function callTool(a: T.Asker, name: string, args: Record<string, unknown> = {}): Promise<string> {
  const s = (k: string) => normalize(String(args[k] ?? ""));
  switch (name) {
    case "tra_cuu_hoi_vien": return (await T.memberLookup(a, String(args.tu_khoa ?? ""))).text;
    case "danh_sach_goi_tap": return (await T.packageList()).text;
    case "lich_lop": return (await T.classSchedule(a, parseDay(s("ngay")))).text;
    case "lich_pt": return (await T.ptSchedule(a, parseDay(s("ngay")))).text;
    case "doanh_thu_thang": return (await T.revenue(a, parsePeriod(s("thang")))).text;
    case "cong_no": return (await T.debts(a)).text;
    case "goi_sap_het_han": return (await T.expiring(a)).text;
    case "hoa_hong_cua_toi": return (await T.myCommission(a, parsePeriod(s("thang")))).text;
    case "tinh_hinh_hom_nay": return (await T.todayStats(a)).text;
    case "huong_dan": return T.howTo(String(args.chu_de ?? "")).text;
    default: return `Không có hàm ${name}`;
  }
}

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function answerGemini(a: T.Asker, history: ChatTurn[], question: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const system =
    `Bạn là trợ lý nội bộ của phần mềm quản lý phòng gym GymApp. Hôm nay là ${fmtDate(today())}. ` +
    `Người đang hỏi: ${a.fullName}, vai trò ${ROLE_LABEL[a.role]}. ` +
    "Trả lời bằng tiếng Việt, ngắn gọn, số tiền dạng 1.000.000 đ, ngày dd/mm/yyyy. " +
    "Chỉ dùng dữ liệu lấy từ các hàm được cung cấp; không bịa số liệu. Nếu hàm báo không có quyền thì nói lại đúng như vậy. " +
    "Câu hỏi ngoài phạm vi phòng gym thì lịch sự từ chối.";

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
      const out = await callTool(a, c.functionCall!.name, c.functionCall!.args);
      responses.push({ functionResponse: { name: c.functionCall!.name, response: { ket_qua: out } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  throw new Error("Gemini gọi hàm quá nhiều lần");
}
