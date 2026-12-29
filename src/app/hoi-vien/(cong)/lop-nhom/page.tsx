import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Badge, Card } from "@/components/ui";
import { BOOKING_STATUS_LABEL } from "@/lib/constants";
import { fmtTime } from "@/lib/format";
import { TZ, toDateInput } from "@/lib/dates";
import { requireMemberPage } from "@/lib/member-auth";
import { memberClasses } from "@/lib/services/portal";
import { selfBookAction, selfCancelAction } from "../../actions";

const dayLabel = (d: Date) => new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

export const metadata: Metadata = { title: "Đặt lớp" };

/** SC27: hội viên tự đặt và hủy chỗ lớp nhóm (BR-32). */
export default async function MemberClassesPage() {
  const m = await requireMemberPage();
  const { classes, daysAhead, cancelHours } = await memberClasses(m.id);
  const days = [...new Set(classes.map((c) => toDateInput(c.startAt)))].map((d) => classes.filter((c) => toDateInput(c.startAt) === d));
  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Đặt lớp nhóm</h1>
        <p className="mt-0.5 text-sm text-slate-500">Đặt trước tối đa {daysAhead} ngày, tự hủy trước giờ lớp ít nhất {cancelHours} giờ.</p>
      </div>
      {days.length === 0 && <Card><p className="text-sm text-slate-500">Chưa có lớp trong {daysAhead} ngày tới.</p></Card>}
      {days.map((list) => (
        <section key={toDateInput(list[0].startAt)}>
          <h2 className="mb-2 text-sm font-semibold text-slate-600 first-letter:uppercase">{dayLabel(list[0].startAt)}</h2>
          <div className="space-y-2">
            {list.map((c) => (
              <div key={c.id} data-testid="lop" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200/80 bg-surface p-4 shadow-sm">
                <div className="w-12 shrink-0 font-semibold tabular-nums">{fmtTime(c.startAt)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.classType.color ?? undefined }} aria-hidden />
                    {c.classType.name}
                    {c.booking && <Badge status={c.booking.status}>{BOOKING_STATUS_LABEL[c.booking.status]}</Badge>}
                  </div>
                  <div className="text-sm text-slate-500">{c.trainer.fullName} · {c.room} · {c.left > 0 ? `còn ${c.left}/${c.capacity} chỗ` : "hết chỗ"}</div>
                </div>
                {c.booking
                  ? c.canCancel && <ActionForm key="huy" action={selfCancelAction.bind(null, c.booking.id)} submitLabel="Hủy chỗ" variant="secondary" confirm={`Hủy chỗ lớp ${c.classType.name} lúc ${fmtTime(c.startAt)}?`} toast inline><></></ActionForm>
                  : !c.included ? <span className="text-sm text-slate-500">Gói của anh/chị chưa gồm lớp này</span>
                  : c.left > 0 && <ActionForm key="dat" action={selfBookAction.bind(null, c.id)} submitLabel="Đặt chỗ" toast inline><></></ActionForm>}
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
