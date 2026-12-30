import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { fmtTime } from "@/lib/format";
import { Card, PageHeader, Table, td } from "@/components/ui";
import { CheckInBox } from "./checkin-box";
import { checkOutAction } from "./actions";

// Trang này được dựng lại sau mỗi lần check-in/check-out, nên chỉ hiện các lượt gần nhất; số lượt trong ngày đếm riêng (ADR-014)
const RECENT = 50;

export const metadata: Metadata = { title: "Check-in" };

export default async function CheckInPage() {
  const t = today();
  const [present, recent, total] = await Promise.all([
    db.checkIn.findMany({ where: { checkInAt: { gte: t }, checkOutAt: null }, include: { member: true, subscription: true }, orderBy: { checkInAt: "desc" } }),
    db.checkIn.findMany({ where: { checkInAt: { gte: t } }, include: { member: true }, orderBy: { checkInAt: "desc" }, take: RECENT }),
    db.checkIn.count({ where: { checkInAt: { gte: t } } }),
  ]);
  return (
    <div>
      <PageHeader title="Check-in hội viên" subtitle="Kiểm tra quyền tập theo gói còn hiệu lực, cảnh báo nợ và sắp hết hạn" />
      <Card><CheckInBox /></Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Đang có mặt (${present.length})`}>
          <Table head={["Vào lúc", "Hội viên", "Gói", ""]} empty={present.length === 0}>
            {present.map((c) => (
              <tr key={c.id}>
                <td className={td}>{fmtTime(c.checkInAt)}</td>
                <td className={td}><Link href={`/members/${c.memberId}`} className="text-blue-700 hover:underline">{c.member.fullName}</Link></td>
                <td className={td}>{c.subscription.packageName}</td>
                <td className={td}>
                  <form action={checkOutAction.bind(null, c.id)}><button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">Check-out</button></form>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title={total > RECENT ? `Lượt hôm nay (${total}), ${RECENT} lượt gần nhất` : `Tất cả lượt hôm nay (${total})`}>
          <Table head={["Vào", "Ra", "Hội viên"]} empty={total === 0}>
            {recent.map((c) => (
              <tr key={c.id}><td className={td}>{fmtTime(c.checkInAt)}</td><td className={td}>{fmtTime(c.checkOutAt)}</td><td className={td}>{c.member.fullName}</td></tr>
            ))}
          </Table>
        </Card>
      </div>
    </div>
  );
}
