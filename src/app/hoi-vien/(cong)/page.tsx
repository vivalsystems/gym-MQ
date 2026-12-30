import type { Metadata } from "next";
import { MemberQr } from "@/components/member-qr";
import { Card } from "@/components/ui";
import { diffDays, today } from "@/lib/dates";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { requireMemberPage } from "@/lib/member-auth";
import { memberCard } from "@/lib/services/portal";
import { getNumber, getSetting } from "@/lib/settings";

// Trang cùng cấp với layout nên không nhận khuôn tên của layout, phải ghi đủ
export const metadata: Metadata = { title: { absolute: "Thẻ QR · Cổng hội viên" } };

/** SC26: thẻ hội viên với mã QR check-in (BR-31) và lịch sắp tới. */
export default async function MemberHomePage() {
  const m = await requireMemberPage();
  const [{ access, openSince, upcoming }, warnDays, phone] = await Promise.all([memberCard(m.id), getNumber("EXPIRY_WARNING_DAYS"), getSetting("GYM_PHONE").catch(() => "")]);
  const ask = phone ? <>Gọi lễ tân <a href={`tel:${phone.replace(/\s/g, "")}`} className="font-medium whitespace-nowrap underline">{phone}</a></> : "Liên hệ lễ tân";
  const left = access ? diffDays(today(), access.endDate) : 0;
  return (
    <>
      <Card>
        {access ? (
          <>
            <p className="mb-2 text-center text-sm text-slate-600">Đưa mã này cho lễ tân quét khi vào tập</p>
            <MemberQr />
            <div className="mt-4 border-t border-slate-100 pt-3 text-center">
              <div className="font-semibold">{access.packageName}</div>
              <div className="text-sm text-slate-500">
                Hết hạn {fmtDate(access.endDate)}
                {access.sessionsTotal ? ` · còn ${access.sessionsTotal - access.sessionsUsed} buổi PT` : ""}
              </div>
              {left <= warnDays && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Gói còn {left} ngày là hết hạn. {ask} để gia hạn.</p>}
              {openSince && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Đã check-in lúc {fmtTime(openSince)}</p>}
            </div>
          </>
        ) : (
          <div className="py-8 text-center">
            <p className="font-semibold">Hôm nay chưa có gói dùng được</p>
            <p className="mt-1 text-sm text-slate-500">Gói đã hết hạn, đang bảo lưu hoặc chưa đến ngày bắt đầu. {ask} để được hỗ trợ.</p>
          </div>
        )}
      </Card>
      <Card title="Lịch sắp tới">
        {upcoming.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lịch. Anh/chị có thể đặt lớp ở mục Đặt lớp.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {upcoming.map((u) => (
              <li key={u.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div>
                  <div className="font-medium">{u.title}</div>
                  <div className="text-sm text-slate-500">{u.sub}</div>
                </div>
                <div className="text-right text-sm tabular-nums">{fmtDateTime(u.startAt)}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
