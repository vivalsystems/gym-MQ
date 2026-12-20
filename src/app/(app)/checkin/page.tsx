import Link from "next/link";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { fmtTime } from "@/lib/format";
import { Card, PageHeader, Table, td } from "@/components/ui";
import { CheckInBox } from "./checkin-box";
import { checkOutAction } from "./actions";

export default async function CheckInPage() {
  const t = today();
  const list = await db.checkIn.findMany({
    where: { checkInAt: { gte: t } },
    include: { member: true, subscription: { include: { package: true } } },
    orderBy: { checkInAt: "desc" },
  });
  const present = list.filter((c) => !c.checkOutAt);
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
                <td className={td}>{c.subscription.package.name}</td>
                <td className={td}>
                  <form action={checkOutAction.bind(null, c.id)}><button className="text-xs text-blue-700 hover:underline">Check-out</button></form>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title={`Tất cả lượt hôm nay (${list.length})`}>
          <Table head={["Vào", "Ra", "Hội viên"]} empty={list.length === 0}>
            {list.map((c) => (
              <tr key={c.id}><td className={td}>{fmtTime(c.checkInAt)}</td><td className={td}>{fmtTime(c.checkOutAt)}</td><td className={td}>{c.member.fullName}</td></tr>
            ))}
          </Table>
        </Card>
      </div>
    </div>
  );
}
