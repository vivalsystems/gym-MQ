import qrcode from "qrcode-generator";
import { getMember } from "@/lib/member-auth";
import { signQr } from "@/lib/services/qr-token";
import { getNumber } from "@/lib/settings";

/** BR-31: phát mã QR check-in mới cho hội viên đang đăng nhập. Trang thẻ gọi lại trước khi mã cũ hết hạn. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const member = await getMember();
  if (!member) return Response.json({ error: "Phiên đăng nhập đã hết hạn" }, { status: 401, headers });
  const ttl = await getNumber("QR_TTL_SECONDS");
  const token = signQr(member.id, ttl);
  const qr = qrcode(0, "M");
  qr.addData(token, "Numeric");
  qr.make();
  return Response.json({ token, ttl, svg: qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true }) }, { headers });
}
