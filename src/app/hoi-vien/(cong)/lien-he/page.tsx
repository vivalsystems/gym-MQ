import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { ContactMessages } from "@/components/contact-messages";
import { Badge, Card, Field, inputCls } from "@/components/ui";
import { CONTACT_KINDS, CONTACT_KIND_LABEL } from "@/lib/constants";
import { requireMemberPage } from "@/lib/member-auth";
import { BODY_MAX, memberContacts } from "@/lib/services/contact";
import { getSetting } from "@/lib/settings";
import { memberReplyAction, sendContactAction } from "./actions";
import { MarkSeen } from "./mark-seen";

export const metadata: Metadata = { title: "Liên hệ phòng gym" };

/** SC34: hội viên nhắn phòng gym theo loại việc và xem trả lời (BR-39). */
export default async function ContactPage() {
  const m = await requireMemberPage();
  const [threads, phone] = await Promise.all([memberContacts(m.id), getSetting("GYM_PHONE").catch(() => "")]);
  return (
    <>
      {threads.some((t) => t.memberUnread) && <MarkSeen key={threads.find((t) => t.memberUnread)!.updatedAt.getTime()} />}
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Liên hệ phòng gym</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Lễ tân đọc và trả lời ngay tại đây, không phải chat trực tuyến.
          {phone && <> Việc gấp xin gọi <a href={`tel:${phone.replace(/\s/g, "")}`} className="font-medium whitespace-nowrap underline">{phone}</a>.</>}
        </p>
      </div>
      <Card title="Gửi tin mới">
        <ActionForm action={sendContactAction} submitLabel="Gửi phòng gym" resetOnSuccess toast draftKey="lien-he">
          <Field label="Loại việc">
            <select name="kind" className={inputCls}>
              {CONTACT_KINDS.map((k) => <option key={k} value={k}>{CONTACT_KIND_LABEL[k]}</option>)}
            </select>
          </Field>
          <Field label="Nội dung"><textarea name="body" rows={4} required maxLength={BODY_MAX} className={inputCls} /></Field>
        </ActionForm>
      </Card>
      {threads.map((t) => (
        <Card key={t.id} title={CONTACT_KIND_LABEL[t.kind]} actions={<Badge tone={t.waitingSince ? "amber" : "green"}>{t.waitingSince ? "Chờ phòng gym trả lời" : "Đã trả lời"}</Badge>}>
          <div data-testid="tin-cua-toi" className="space-y-3">
            <ContactMessages messages={t.messages} viewer="MEMBER" />
            <details>
              <summary className="cursor-pointer text-sm font-medium text-blue-700">Nhắn thêm</summary>
              <ActionForm action={memberReplyAction.bind(null, t.id)} submitLabel="Gửi" variant="secondary" resetOnSuccess toast className="mt-2">
                <textarea name="body" aria-label="Nội dung nhắn thêm" rows={2} required maxLength={BODY_MAX} className={inputCls} />
              </ActionForm>
            </details>
          </div>
        </Card>
      ))}
    </>
  );
}
