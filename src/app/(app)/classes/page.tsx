import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { addDays, parseDateInput, startOfWeek, toDateInput, today } from "@/lib/dates";
import { fmtDate, fmtTime } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Card, Field, LinkButton, PageHeader, inputCls } from "@/components/ui";
import { createClassAction } from "./actions";

const WD = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

export const metadata: Metadata = { title: "Lịch lớp" };

export default async function ClassesPage({ searchParams }: PageProps<"/classes">) {
  const session = await requireSession();
  const sp = await searchParams;
  const weekStart = startOfWeek(typeof sp.week === "string" ? parseDateInput(sp.week) : today());
  const weekEnd = addDays(weekStart, 7);
  const [sessions, types, trainers] = await Promise.all([
    db.classSession.findMany({
      where: {
        startAt: { gte: weekStart, lt: weekEnd },
        trainerId: session.role === "TRAINER" ? (session.employeeId ?? -1) : undefined,
      },
      include: { classType: true, trainer: true, bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } },
      orderBy: { startAt: "asc" },
    }),
    db.classType.findMany({ orderBy: { name: "asc" } }),
    db.employee.findMany({ where: { position: "TRAINER", status: "ACTIVE" } }),
  ]);
  const canCreate = (ACTION_ROLES.classWrite as readonly string[]).includes(session.role);
  return (
    <div>
      <PageHeader
        title="Lịch lớp nhóm"
        subtitle={`Tuần ${fmtDate(weekStart)} – ${fmtDate(addDays(weekEnd, -1))}`}
        actions={<>
          <LinkButton variant="secondary" href={`/classes?week=${toDateInput(addDays(weekStart, -7))}`}>← Tuần trước</LinkButton>
          <LinkButton variant="secondary" href="/classes">Tuần này</LinkButton>
          <LinkButton variant="secondary" href={`/classes?week=${toDateInput(weekEnd)}`}>Tuần sau →</LinkButton>
        </>}
      />
      <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
        {WD.map((label, i) => {
          const day = addDays(weekStart, i);
          const items = sessions.filter((s) => s.startAt >= day && s.startAt < addDays(day, 1));
          const isToday = toDateInput(day) === toDateInput(today());
          return (
            <div key={i} className={`min-h-40 rounded-lg border bg-white p-2 ${isToday ? "border-blue-500" : "border-slate-200"}`}>
              <div className="mb-2 text-center text-sm font-medium">{label}<div className="text-xs text-slate-500">{fmtDate(day)}</div></div>
              <div className="space-y-1.5">
                {items.map((s) => (
                  <Link key={s.id} href={`/classes/${s.id}`} className="block rounded p-1.5 text-xs text-white hover:opacity-90" style={{ background: s.status === "CANCELLED" ? "#94a3b8" : (s.classType.color ?? "#2563eb") }}>
                    <div className="font-semibold">{fmtTime(s.startAt)} {s.classType.name}</div>
                    <div>{s.trainer.fullName}</div>
                    <div>{s.bookings.length}/{s.capacity} chỗ{s.status === "CANCELLED" ? " · đã hủy" : ""}</div>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {canCreate && (
        <Card title="Tạo buổi lớp" className="mt-4">
          <ActionForm action={createClassAction} submitLabel="Tạo buổi lớp">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Loại lớp"><select name="classTypeId" className={inputCls}>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
              <Field label="Huấn luyện viên"><select name="trainerId" className={inputCls}>{trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select></Field>
              <Field label="Phòng"><input name="room" defaultValue="Phòng Group X" className={inputCls} /></Field>
              <Field label="Sức chứa"><input name="capacity" type="number" defaultValue={20} className={inputCls} /></Field>
              <Field label="Ngày"><input name="date" type="date" defaultValue={toDateInput(today())} className={inputCls} /></Field>
              <Field label="Giờ bắt đầu"><input name="start" type="time" defaultValue="18:00" className={inputCls} /></Field>
              <Field label="Thời lượng (phút)"><input name="durationMin" type="number" defaultValue={60} className={inputCls} /></Field>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
