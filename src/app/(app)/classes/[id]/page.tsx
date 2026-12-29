import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { fmtDate, fmtTime } from "@/lib/format";
import { toDateInput } from "@/lib/dates";
import { BOOKING_STATUS_LABEL, SESSION_STATUS_LABEL } from "@/lib/constants";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, Table, inputCls, td } from "@/components/ui";
import { bookClassAction, bookingStatusAction, finishClassAction } from "../actions";

export const metadata: Metadata = { title: "Chi tiết buổi lớp" };

export default async function ClassDetailPage({ params }: PageProps<"/classes/[id]">) {
  const session = await requireSession();
  const { id } = await params;
  const s = await db.classSession.findUnique({
    where: { id: Number(id) },
    include: { classType: true, trainer: true, originalTrainer: true, bookings: { include: { member: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!s) notFound();
  // BR-25: HLV chỉ xem buổi lớp mình dạy (danh sách đặt chỗ có tên, mã hội viên); buổi của HLV khác trả 404
  if (session.role === "TRAINER" && s.trainerId !== session.employeeId) notFound();
  const active = s.bookings.filter((b) => b.status === "BOOKED" || b.status === "ATTENDED").length;
  const canBook = (ACTION_ROLES.bookingWrite as readonly string[]).includes(session.role) && s.status === "SCHEDULED";
  // Chỉ nạp danh sách hội viên cho ô "đặt chỗ" khi người xem có quyền đặt chỗ (không gửi dữ liệu thừa xuống trình duyệt)
  const members = canBook ? await db.member.findMany({ where: { status: "ACTIVE" }, orderBy: { fullName: "asc" } }) : [];
  const canMark = (ACTION_ROLES.classAttendance as readonly string[]).includes(session.role) && (session.role !== "TRAINER" || s.trainerId === session.employeeId);
  // BR-27: Quản lý/Lễ tân đổi HLV dạy thay cho buổi chưa diễn ra (thao tác ở trang Dạy thay)
  const canSubstitute = (ACTION_ROLES.trainerSubstitute as readonly string[]).includes(session.role) && s.status === "SCHEDULED" && s.startAt > new Date();
  const day = toDateInput(s.startAt);
  return (
    <div>
      <PageHeader
        title={`${s.classType.name} – ${fmtDate(s.startAt)} ${fmtTime(s.startAt)}`}
        subtitle={`${s.trainer.fullName}${s.originalTrainer ? ` (dạy thay cho ${s.originalTrainer.fullName}: ${s.substituteReason ?? ""})` : ""} · ${s.room} · ${active}/${s.capacity} chỗ`}
        actions={canSubstitute ? <Link href={`/day-thay?trainer=${s.trainerId}&from=${day}&to=${day}`} className="rounded border px-3 py-1.5 text-sm hover:bg-slate-50">Đổi HLV</Link> : undefined}
      />
      <Card
        title="Danh sách đặt chỗ"
        actions={<div className="flex items-center gap-2">
          <Badge status={s.status}>{SESSION_STATUS_LABEL[s.status]}</Badge>
          {canMark && s.status === "SCHEDULED" && (<>
            <form action={finishClassAction.bind(null, s.id, "DONE")}><button className="rounded border px-2 py-1 text-xs hover:bg-slate-50">Kết thúc lớp</button></form>
            <form action={finishClassAction.bind(null, s.id, "CANCELLED")}><button className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50">Hủy lớp</button></form>
          </>)}
        </div>}
      >
        <Table head={["#", "Hội viên", "Mã", "Trạng thái", "Điểm danh"]} empty={s.bookings.length === 0}>
          {s.bookings.map((b, i) => (
            <tr key={b.id}>
              <td className={td}>{i + 1}</td><td className={td}>{b.member.fullName}</td><td className={td}>{b.member.code}</td>
              <td className={td}><Badge status={b.status}>{BOOKING_STATUS_LABEL[b.status]}</Badge></td>
              <td className={td}>
                {canMark && b.status !== "CANCELLED" && (
                  <div className="flex gap-2 text-xs">
                    <form action={bookingStatusAction.bind(null, b.id, s.id, "ATTENDED")}><button className="text-green-700 hover:underline">Có mặt</button></form>
                    <form action={bookingStatusAction.bind(null, b.id, s.id, "NO_SHOW")}><button className="text-red-600 hover:underline">Vắng</button></form>
                    {b.status === "BOOKED" && <form action={bookingStatusAction.bind(null, b.id, s.id, "CANCELLED")}><button className="text-slate-500 hover:underline">Hủy chỗ</button></form>}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {canBook && (
          <div className="mt-4 border-t pt-3">
            <ActionForm action={bookClassAction.bind(null, s.id)} submitLabel="Đặt chỗ" inline>
              <select name="memberId" className={inputCls}>
                <option value="">-- Chọn hội viên --</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.fullName} ({m.code})</option>)}
              </select>
            </ActionForm>
          </div>
        )}
      </Card>
    </div>
  );
}
