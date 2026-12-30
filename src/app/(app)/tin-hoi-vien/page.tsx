import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ContactMessages } from "@/components/contact-messages";
import { Badge, Card, PageHeader, inputCls } from "@/components/ui";
import { requirePageRole } from "@/lib/auth";
import { CONTACT_KIND_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { BODY_MAX, staffContacts, waitedText } from "@/lib/services/contact";
import { replyAction, skipAction } from "./actions";

export const metadata: Metadata = { title: "Tin hội viên" };

type Thread = Awaited<ReturnType<typeof staffContacts>>["waiting"][number];

/** SC35: lễ tân trả lời tin hội viên gửi từ mục "Liên hệ phòng gym" (BR-39). */
export default async function MemberMessagesPage() {
  await requirePageRole(ACTION_ROLES.contactReply);
  const { waiting, answered } = await staffContacts();
  const now = new Date();
  return (
    <div>
      <PageHeader title="Tin hội viên" subtitle="Hội viên gửi từ mục Liên hệ phòng gym trên cổng hội viên. Tin chờ lâu nhất xếp trước." />
      {waiting.length === 0 && <Card><p className="text-sm text-slate-500">Không có tin nào chờ trả lời.</p></Card>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {waiting.map((t) => (
          <section key={t.id} id={`tin-${t.id}`} data-testid="tin-cho" className="scroll-mt-28 space-y-4 rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <Sender t={t} />
              <Badge tone="amber">Chờ {waitedText(t.waitingSince!, now)}</Badge>
            </div>
            <ContactMessages messages={t.messages} viewer="STAFF" />
            <Reply t={t} />
            {t.messages.some((m) => m.side === "STAFF") && (
              <ActionForm action={skipAction.bind(null, t.id, t.messages.at(-1)!.id)} submitLabel="Không cần trả lời thêm" variant="secondary" toast inline>{null}</ActionForm>
            )}
          </section>
        ))}
      </div>
      {answered.length > 0 && (
        <Card title="Đã trả lời gần đây" className="mt-4">
          <ul className="divide-y divide-slate-100">
            {answered.map((t) => (
              <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                <details>
                  <summary className="cursor-pointer text-sm">{t.member.fullName} · {CONTACT_KIND_LABEL[t.kind]} · {fmtDate(t.updatedAt)}{t.memberUnread ? " · hội viên chưa xem" : ""}</summary>
                  <div className="mt-3 max-w-2xl space-y-3"><Sender t={t} /><ContactMessages messages={t.messages} viewer="STAFF" /><Reply t={t} more /></div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** Ai gửi, việc gì, đang dùng gói nào: đủ để trả lời mà không phải mở trang khác. Xin bảo lưu thì bấm gói để làm luôn. */
function Sender({ t }: { t: Thread }) {
  return (
    <div className="min-w-0 text-sm">
      <div className="font-semibold">{CONTACT_KIND_LABEL[t.kind]}</div>
      <Link href={`/members/${t.member.id}`} className="font-medium text-blue-700 hover:underline">{t.member.fullName}</Link>
      <span className="text-slate-500"> · {t.member.code} · {t.member.phone}</span>
      {t.member.subscriptions.length === 0 && <div className="text-slate-500">Không có gói đang hiệu lực</div>}
      {t.member.subscriptions.map((s) => (
        <div key={s.id} className="text-slate-500">
          <Link href={`/subscriptions/${s.id}`} className="text-blue-700 hover:underline">{s.packageName}</Link>, hết hạn {fmtDate(s.endDate)}{s.status === "FROZEN" ? ", đang bảo lưu" : ""}
        </div>
      ))}
    </div>
  );
}

function Reply({ t, more = false }: { t: Thread; more?: boolean }) {
  return (
    <ActionForm action={replyAction.bind(null, t.id, t.messages.at(-1)!.id)} submitLabel={more ? "Nhắn thêm" : "Gửi trả lời"} variant={more ? "secondary" : "primary"} resetOnSuccess toast>
      <textarea name="body" aria-label="Nội dung trả lời" rows={more ? 2 : 3} required maxLength={BODY_MAX} placeholder="Viết trả lời cho hội viên" className={inputCls} />
    </ActionForm>
  );
}
