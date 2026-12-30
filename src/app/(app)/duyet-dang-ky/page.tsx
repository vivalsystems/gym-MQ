import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, inputCls } from "@/components/ui";
import { requirePageRole } from "@/lib/auth";
import { REGISTRATION_STATUS_LABEL } from "@/lib/constants";
import { toDateInput, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { ACTION_ROLES } from "@/lib/permissions";
import { ownedBy } from "@/lib/package-access";
import { decodeWeekdays, describePattern } from "@/lib/pt-pattern";
import { packageOptions } from "@/lib/services/packages";
import { REG_NOTE_MAX, staffRegistrations, wishPattern, type PortalState } from "@/lib/services/registration";
import { saleSlotSearch } from "../subscriptions/actions";
import { RegistrationPackages } from "../subscriptions/new/package-fields";
import { approveAction, rejectAction } from "./actions";

const sameName = (a: string, b: string) => a.normalize("NFC").trim().toLowerCase() === b.normalize("NFC").trim().toLowerCase();
const PORTAL_NOTE: Record<PortalState, string> = {
  KEEP: "Giữ mật khẩu đang dùng, bỏ mật khẩu vừa gửi",
  LOCKED: "Đang khóa, duyệt không mở khóa",
  CODE: "Chưa có mật khẩu, duyệt xong hệ thống cấp mã kích hoạt",
};

const link = "font-medium text-blue-700 hover:underline";

export const metadata: Metadata = { title: "Đăng ký trực tuyến" };

/** SC32: lễ tân duyệt đăng ký hội viên trực tuyến (BR-36). */
export default async function RegistrationsPage() {
  await requirePageRole(ACTION_ROLES.registrationHandle);
  const [list, packages, trainers] = await Promise.all([
    staffRegistrations(),
    packageOptions(),
    db.employee.findMany({ where: { position: "TRAINER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="Đăng ký trực tuyến" subtitle="Gọi xác nhận với khách rồi duyệt. Duyệt thì hệ thống giả định đã thu đủ tiền, lập hồ sơ, các gói đã chọn, phiếu thu giả định cho từng gói và mở cổng hội viên. Số điện thoại đã có hồ sơ thì gói được thêm vào hồ sơ đó. Chỉ duyệt khi khách nhận chính mình đã gửi đăng ký." />
      {list.length === 0 && <Card><p className="text-sm text-slate-500">Chưa có đăng ký nào.</p></Card>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* Đăng ký chờ và đã xử lý nằm chung một danh sách: thẻ vừa duyệt giữ nguyên component nên mã kích hoạt không mất khi trang tải lại */}
        {list.map((r) => {
          const pending = r.status === "PENDING";
          const pattern = wishPattern({ weekdays: decodeWeekdays(r.weekdays), startTime: r.startTime });
          const ex = r.existing;
          const asked = packages.filter((p) => r.packages.some((x) => x.packageId === p.id));
          const allOwned = !!ex && asked.length > 0 && asked.every((p) => ownedBy(p, today(), ex.held));
          return (
            <section key={r.id} data-testid="dang-ky" className="space-y-4 rounded-xl border border-slate-200/80 bg-surface p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3 text-sm">
                <div>
                  <div className="text-base font-semibold text-slate-900">{r.fullName ?? "Đã xóa thông tin khách"}</div>
                  {r.phone && <a href={`tel:${r.phone}`} className={link}>{r.phone}</a>}
                  <div className="text-slate-500">Gửi lúc {fmtDateTime(r.createdAt)}</div>
                </div>
                <Badge status={r.status}>{REGISTRATION_STATUS_LABEL[r.status]}</Badge>
              </div>
              <dl className="grid grid-cols-[7rem_1fr] gap-y-1 text-sm">
                <dt className="text-slate-500">Gói quan tâm</dt><dd>{r.packages.map((x) => x.package.name).join(", ")}</dd>
                <dt className="text-slate-500">Muốn tập</dt><dd>{describePattern(pattern).replace(/ \(.*\)$/, "")}</dd>
                {r.note && <><dt className="text-slate-500">Ghi chú</dt><dd className="break-words">{r.note}</dd></>}
                {pending && !ex && <><dt className="text-slate-500">Mật khẩu cổng</dt><dd>{r.hasPassword ? "Khách đã tự đặt, duyệt xong đăng nhập được ngay" : "Chưa có, duyệt xong hệ thống cấp mã kích hoạt"}</dd></>}
                {r.handledAt && <><dt className="text-slate-500">Xử lý</dt><dd>{r.handledBy}, {fmtDateTime(r.handledAt)}</dd></>}
                {r.rejectReason && <><dt className="text-slate-500">Lý do</dt><dd className="break-words">{r.rejectReason}</dd></>}
                {r.member && <><dt className="text-slate-500">Hồ sơ</dt><dd><Link href={`/members/${r.member.id}`} className={link}>{r.member.code}</Link></dd></>}
                {r.subscriptions.length > 0 && <><dt className="text-slate-500">Đăng ký gói</dt><dd>{r.subscriptions.map((x) => <div key={x.id}><Link href={`/subscriptions/${x.id}`} className={link}>{x.code}</Link> {x.packageName}</div>)}</dd></>}
              </dl>
              {ex && (
                <div data-testid="ho-so-cu" className="space-y-2 rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-slate-700">
                  <p className="font-semibold text-brand-700">Khách cũ: số này thuộc hồ sơ {ex.code}</p>
                  <dl className="grid grid-cols-[7rem_1fr] gap-y-1">
                    <dt className="text-slate-500">Tên vừa gửi</dt><dd>{r.fullName}</dd>
                    <dt className="text-slate-500">Tên trong hồ sơ</dt><dd><Link href={`/members/${ex.id}`} className={link}>{ex.fullName} ({ex.code})</Link></dd>
                    <dt className="text-slate-500">Gói còn hạn</dt><dd>{ex.held.length ? ex.held.map((h) => <div key={h.code}>{h.packageName} ({h.code}), đến {fmtDate(h.endDate)}</div>) : "Không có"}</dd>
                    <dt className="text-slate-500">Cổng hội viên</dt><dd>{PORTAL_NOTE[ex.portal]}</dd>
                  </dl>
                  {!sameName(r.fullName ?? "", ex.fullName) && <p className="rounded-md bg-amber-50 p-2 text-amber-800">Hai tên khác nhau. Gọi {r.phone} hỏi đúng là {ex.fullName} đăng ký thêm gói rồi mới duyệt; không đúng thì từ chối.</p>}
                  {ex.status !== "ACTIVE" && <p className="rounded-md bg-amber-50 p-2 text-amber-800">Hồ sơ đang ngừng hoạt động. Duyệt sẽ mở lại hồ sơ.</p>}
                </div>
              )}
              <ActionForm key="duyet" action={approveAction.bind(null, r.id, ex?.id ?? null)} submitLabel={ex ? `Duyệt, thêm gói vào hồ sơ ${ex.code}, giả định đã thu đủ tiền` : "Duyệt, giả định đã thu đủ tiền"} doneView closed={!pending}>
                <div className="grid gap-3 md:grid-cols-2">
                  <RegistrationPackages packages={packages} trainers={trainers} search={saleSlotSearch} existing={ex ? { id: ex.id, held: ex.held } : undefined} initial={{ packageIds: r.packages.map((x) => x.packageId), pattern, startDate: toDateInput(today()) }} />
                </div>
              </ActionForm>
              {pending && (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-red-600">Từ chối</summary>
                  <ActionForm action={rejectAction.bind(null, r.id)} submitLabel="Xác nhận từ chối" variant="danger" className="mt-2" confirm="Từ chối sẽ xóa hẳn họ tên, số điện thoại và mật khẩu của khách. Tiếp tục?">
                    <input name="reason" aria-label="Lý do từ chối" placeholder="Lý do từ chối" defaultValue={allOwned ? "Khách đang có sẵn quyền của gói đã chọn" : undefined} maxLength={REG_NOTE_MAX} className={inputCls} />
                  </ActionForm>
                </details>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
