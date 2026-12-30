import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { fmtDate, fmtTime } from "@/lib/format";
import { toDateInput } from "@/lib/dates";
import { BOOKING_STATUS_LABEL, SESSION_STATUS_LABEL } from "@/lib/constants";
import { MemberSelect } from "@/components/member-select";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, Table, btnSecondary, td } from "@/components/ui";
import { bookClassAction, bookingStatusAction, finishClassAction } from "../actions";

export const metadata: Metadata = { title: "Chi tiết buổi lớp" };

export default async function ClassDetailPage({ params }: PageProps<"/classes/[id]">) {
  const session = await requireSession();
  const { id } = await params;
  const s = await db.classSession.findUnique({
    where: { id: Number(id) || -1 },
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
  const now = new Date();
  const day = toDateInput(s.startAt);
  return (
    <div>
      <PageHeader
        title={`${s.classType.name} – ${fmtDate(s.startAt)} ${fmtTime(s.startAt)}`}
        subtitle={`${s.trainer.fullName}${s.originalTrainer ? ` (dạy thay cho ${s.originalTrainer.fullName}: ${s.substituteReason ?? ""})` : ""} · ${s.room} · ${active}/${s.capacity} chỗ`}
        actions={canSubstitute ? <Link href={`/day-thay?trainer=${s.trainerId}&from=${day}&to=${day}`} className={`rounded-lg px-3.5 py-2 text-sm font-medium ${btnSecondary}`}>Đổi HLV</Link> : undefined}
      />
      <Card
        title="Danh sách đặt chỗ"
        actions={<div className="flex items-center gap-2">
          <Badge status={s.status}>{SESSION_STATUS_LABEL[s.status]}</Badge>
          {canMark && s.status === "SCHEDULED" && (<>
            {s.startAt <= now && <ActionForm action={finishClassAction.bind(null, s.id, "DONE")} submitLabel="Kết thúc lớp" variant="secondary" confirm="Kết thúc lớp? Kiểm tra đã điểm danh đủ, vì kết thúc rồi thì lớp không nhận đặt chỗ nữa." toast inline>{null}</ActionForm>}
            <ActionForm action={finishClassAction.bind(null, s.id, "CANCELLED")} submitLabel="Hủy lớp" variant="danger" confirm={`Hủy cả buổi lớp này? ${active} người đang có chỗ, cần tự gọi báo cho họ. Hủy rồi không mở lại được.`} toast inline>{null}</ActionForm>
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
                  <div className="flex flex-wrap gap-2">
                    {b.status !== "ATTENDED" && <ActionForm action={bookingStatusAction.bind(null, b.id, s.id, "ATTENDED")} submitLabel="Có mặt" variant="secondary" toast inline>{null}</ActionForm>}
                    {b.status !== "NO_SHOW" && <ActionForm action={bookingStatusAction.bind(null, b.id, s.id, "NO_SHOW")} submitLabel="Vắng" variant="secondary" toast inline>{null}</ActionForm>}
                    {b.status === "BOOKED" && <ActionForm action={bookingStatusAction.bind(null, b.id, s.id, "CANCELLED")} submitLabel="Hủy chỗ" variant="secondary" confirm={`Hủy chỗ của ${b.member.fullName}?`} toast inline>{null}</ActionForm>}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {canBook && (
          <div className="mt-4 border-t pt-3">
            <ActionForm action={bookClassAction.bind(null, s.id)} submitLabel="Đặt chỗ" className="max-w-md">
              <h3 className="text-sm font-semibold">Đặt chỗ cho hội viên</h3>
              <MemberSelect members={members.map((m) => ({ id: m.id, code: m.code, fullName: m.fullName, phone: m.phone }))} />
            </ActionForm>
          </div>
        )}
      </Card>
    </div>
  );
}
