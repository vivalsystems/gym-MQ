import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { MEMBER_LINKS } from "@/lib/member-links";
import { MemberQr } from "@/components/member-qr";
import { Card } from "@/components/ui";
import { diffDays, today } from "@/lib/dates";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { requireMemberPage } from "@/lib/member-auth";
import { unreadReplyCount } from "@/lib/services/contact";
import { ratableSessions } from "@/lib/services/feedback";
import { memberCard } from "@/lib/services/portal";
import { getNumber, getSetting } from "@/lib/settings";

// Trang cùng cấp với layout nên không nhận khuôn tên của layout, phải ghi đủ
export const metadata: Metadata = { title: { absolute: "Trang chính · Cổng hội viên" } };

/** SC26: lời chào kèm các gói đang dùng, nút chức năng, thẻ vào phòng tập (mã QR, BR-31) và lịch sắp tới. */
export default async function MemberHomePage() {
  const m = await requireMemberPage();
  const [{ packages, openSince, upcoming }, warnDays, phone, replies, rated] = await Promise.all([memberCard(m.id), getNumber("EXPIRY_WARNING_DAYS"), getSetting("GYM_PHONE").catch(() => ""), unreadReplyCount(m.id), ratableSessions(m.id)]);
  const toRate = rated.filter((s) => !s.feedback);
  const ask = phone ? <>Gọi lễ tân <a href={`tel:${phone.replace(/\s/g, "")}`} className="font-medium whitespace-nowrap underline">{phone}</a></> : "Liên hệ lễ tân";
  const access = packages[0]; // gói tính khi check-in (BR-07)
  const left = access ? diffDays(today(), access.endDate) : 0;
  const hello = `Chào ${m.fullName.trim().split(/\s+/).at(-1)}`;
  return (
    <>
      {replies > 0 && (
        <Link href="/hoi-vien/lien-he" className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          Phòng gym đã trả lời tin của anh/chị <span className="shrink-0 underline">Xem trả lời</span>
        </Link>
      )}
      <Card>
        {access ? (
          <>
            <h1 className="text-lg font-semibold">{hello}, anh/chị đã là hội viên</h1>
            <ul className="mt-2 space-y-2" data-testid="goi-dang-dung">
              {packages.map((s) => (
                <li key={s.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{s.packageName}</span>
                  <span className="text-right text-slate-500">
                    {s.sessionsTotal ? <span className="whitespace-nowrap">Còn {s.sessionsTotal - s.sessionsUsed} buổi · </span> : ""}
                    <span className="whitespace-nowrap">Hết hạn {fmtDate(s.endDate)}</span>
                  </span>
                </li>
              ))}
            </ul>
            {left <= warnDays && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{access.packageName} còn {left} ngày là hết hạn. {ask} để gia hạn.</p>}
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">{hello}, hôm nay anh/chị chưa có gói dùng được</h1>
            <p className="mt-1 text-sm text-slate-500">Gói đã hết hạn, đang bảo lưu hoặc chưa đến ngày bắt đầu. {ask} để được hỗ trợ.</p>
          </>
        )}
      </Card>
      <nav aria-label="Chức năng" className="grid grid-cols-2 gap-3">
        {MEMBER_LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="flex flex-col items-center gap-2 rounded-xl border border-slate-200/80 bg-surface px-2 py-4 text-sm font-medium shadow-sm hover:border-brand-600">
            <Icon name={l.icon} className="h-6 w-6 text-brand-600" />
            {l.title ?? l.label}
          </Link>
        ))}
      </nav>
      {rated.length > 0 && (
        <Link href="/hoi-vien/danh-gia" data-testid="moi-danh-gia" className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-surface p-4 shadow-sm hover:border-brand-600">
          <Icon name="star" className="h-6 w-6 shrink-0 text-amber-500" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Đánh giá buổi tập</span>
            <span className="block text-sm text-slate-500">
              {toRate.length === 0 ? "Xem hoặc sửa đánh giá đã gửi" : toRate.length === 1 ? `${toRate[0].title} với ${toRate[0].trainerName}` : `${toRate.length} buổi vừa tập đang chờ đánh giá`}
            </span>
          </span>
          <Icon name="chevron-right" className="h-5 w-5 shrink-0 text-slate-400" />
        </Link>
      )}
      {access && (
        <Card>
          <div className="mb-2 text-center">
            <h2 className="font-semibold">Thẻ vào phòng tập</h2>
            <p className="text-sm text-slate-500">Chỉ dùng khi đến quầy lễ tân</p>
          </div>
          <MemberQr />
          {openSince && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-700">Đã check-in lúc {fmtTime(openSince)}</p>}
        </Card>
      )}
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
