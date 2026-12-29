import type { Metadata } from "next";
import { db } from "@/lib/db";
import { addDays, periodOf, periodRange, toDateInput, today, vnParts, addMonthsPeriod } from "@/lib/dates";
import { fmtPeriod } from "@/lib/format";
import { getSetting } from "@/lib/settings";
import { ActionForm } from "@/components/action-form";
import { Card, Field, LinkButton, PageHeader, inputCls } from "@/components/ui";
import { saveAttendanceAction } from "./actions";

const CELL: Record<string, { t: string; c: string }> = {
  PRESENT: { t: "✓", c: "bg-green-100 text-green-800" },
  LATE: { t: "M", c: "bg-amber-100 text-amber-800" },
  ABSENT: { t: "V", c: "bg-red-100 text-red-700" },
  LEAVE: { t: "P", c: "bg-blue-100 text-blue-700" },
};

export const metadata: Metadata = { title: "Chấm công" };

export default async function AttendancePage({ searchParams }: PageProps<"/attendance">) {
  const sp = await searchParams;
  const period = typeof sp.period === "string" && /^\d{4}-\d{2}$/.test(sp.period) ? sp.period : periodOf(today());
  const { from, to } = periodRange(period);
  const nDays = Math.round((to.getTime() - from.getTime()) / 86400_000);
  const [emps, rows, start, grace, marked] = await Promise.all([
    db.employee.findMany({ where: { status: "ACTIVE" }, orderBy: { code: "asc" } }),
    db.attendance.findMany({ where: { workDate: { gte: from, lt: to } } }),
    getSetting("WORK_START_TIME"),
    getSetting("LATE_GRACE_MINUTES"),
    db.attendance.findMany({ where: { workDate: { gte: today(), lt: addDays(today(), 1) } }, select: { employeeId: true } }),
  ]);
  const doneToday = new Set(marked.map((a) => a.employeeId));
  const nextId = (emps.find((e) => !doneToday.has(e.id)) ?? emps[0])?.id;
  const key = (e: number, d: Date) => `${e}-${toDateInput(d)}`;
  const map = new Map(rows.map((r) => [key(r.employeeId, r.workDate), r]));
  const days = Array.from({ length: nDays }, (_, i) => addDays(from, i));

  return (
    <div>
      <PageHeader
        title={`Bảng chấm công tháng ${fmtPeriod(period)}`}
        subtitle={`Giờ bắt đầu ca ${start}, miễn ${grace} phút. ✓ đúng giờ · M đi muộn · V vắng · P nghỉ phép`}
        actions={<>
          <LinkButton variant="secondary" href={`/attendance?period=${addMonthsPeriod(period, -1)}`}>← Tháng trước</LinkButton>
          <LinkButton variant="secondary" href={`/attendance?period=${addMonthsPeriod(period, 1)}`}>Tháng sau →</LinkButton>
        </>}
      />
      <Card>
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white px-2 py-1 text-left">Nhân viên</th>
                {days.map((d) => {
                  const p = vnParts(d);
                  return <th key={d.getTime()} className={`w-7 px-0.5 py-1 text-center ${p.weekday === 0 ? "text-red-500" : "text-slate-500"}`}>{p.day}</th>;
                })}
                <th className="px-2">Công</th><th className="px-2">Muộn</th>
              </tr>
            </thead>
            <tbody>
              {emps.map((e) => {
                let work = 0, late = 0;
                return (
                  <tr key={e.id} className="border-t">
                    <td className="sticky left-0 whitespace-nowrap bg-white px-2 py-1">{e.fullName}</td>
                    {days.map((d) => {
                      const a = map.get(key(e.id, d));
                      if (a && (a.status === "PRESENT" || a.status === "LATE")) work++;
                      if (a?.status === "LATE") late++;
                      return (
                        <td key={d.getTime()} className="p-0.5 text-center">
                          {a && <span title={a.status === "LATE" ? `Muộn ${a.lateMinutes} phút` : a.note ?? ""} className={`inline-block w-6 rounded ${CELL[a.status].c}`}>{CELL[a.status].t}</span>}
                        </td>
                      );
                    })}
                    <td className="px-2 text-center font-semibold">{work}</td>
                    <td className="px-2 text-center">{late}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title={`Chấm công ngày (hôm nay đã chấm ${emps.filter((e) => doneToday.has(e.id)).length}/${emps.length})`} className="mt-4">
        {/* Lưu xong một người thì form chọn sẵn người kế tiếp chưa chấm hôm nay */}
        <ActionForm key={nextId} action={saveAttendanceAction} toast submitLabel="Lưu chấm công">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Nhân viên" className="lg:col-span-2">
              <select name="employeeId" defaultValue={nextId} className={inputCls}>{emps.map((e) => <option key={e.id} value={e.id}>{e.fullName} ({e.code}){doneToday.has(e.id) ? ", đã chấm hôm nay" : ""}</option>)}</select>
            </Field>
            <Field label="Ngày"><input type="date" name="workDate" defaultValue={toDateInput(today())} className={inputCls} /></Field>
            <Field label="Tình trạng">
              <select name="status" className={inputCls}><option value="PRESENT">Có mặt</option><option value="ABSENT">Vắng</option><option value="LEAVE">Nghỉ phép</option></select>
            </Field>
            <Field label="Giờ vào"><input type="time" name="checkIn" defaultValue="07:55" className={inputCls} /></Field>
            <Field label="Giờ ra"><input type="time" name="checkOut" defaultValue="17:00" className={inputCls} /></Field>
            <Field label="Ghi chú" className="sm:col-span-2 lg:col-span-6"><input name="note" className={inputCls} /></Field>
          </div>
          <p className="text-xs text-slate-500">Hệ thống tự xác định đúng giờ/đi muộn từ giờ vào và tham số ca làm việc.</p>
        </ActionForm>
      </Card>
    </div>
  );
}
