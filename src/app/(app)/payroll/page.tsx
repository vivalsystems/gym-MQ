import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES, isOwnPayrollOnly } from "@/lib/permissions";
import { addMonthsPeriod, periodOf, today } from "@/lib/dates";
import { fmtDate, fmtPeriod, money } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";
import { computePayrollAction } from "./actions";

export const metadata: Metadata = { title: "Bảng lương" };

export default async function PayrollPage() {
  const session = await requireSession();
  const mineOnly = isOwnPayrollOnly(session.role);
  const list = await db.payroll.findMany({
    orderBy: { period: "desc" },
    include: { items: { where: mineOnly ? { employeeId: session.employeeId ?? -1 } : undefined } },
  });
  const canCompute = (ACTION_ROLES.payrollCompute as readonly string[]).includes(session.role);
  // Tháng trước chưa lập thì chọn sẵn, vì đó là kỳ "Việc hôm nay" đang nhắc
  const lastPeriod = addMonthsPeriod(periodOf(today()), -1);
  return (
    <div>
      <PageHeader title={mineOnly ? "Phiếu lương của tôi" : "Bảng lương"} subtitle="Lương đơn giản hóa: lương theo ngày công + phụ cấp + hoa hồng + thưởng chuyên cần (chưa tính BHXH, thuế TNCN)" />
      <Card>
        <Table head={["Kỳ", "Ngày công chuẩn", ...(mineOnly ? ["Thực lĩnh"] : ["Số nhân viên", "Tổng thực lĩnh"]), "Trạng thái", "Ngày duyệt", ""]} empty={list.length === 0}>
          {list.map((p) => (
            <tr key={p.id}>
              <td className={td}>{fmtPeriod(p.period)}</td><td className={tdNum}>{p.standardDays}</td>{!mineOnly && <td className={tdNum}>{p.items.length}</td>}
              <td className={tdNum}>{money(p.items.reduce((s, i) => s + i.netPay, 0))}</td>
              <td className={td}><Badge status={p.status}>{p.status === "APPROVED" ? "Đã duyệt" : "Bản nháp"}</Badge></td>
              <td className={td}>{fmtDate(p.approvedAt)}</td>
              <td className={td}><Link href={`/payroll/${p.period}`} className="inline-block px-2 py-1.5 font-medium text-blue-700 hover:underline">Xem</Link></td>
            </tr>
          ))}
        </Table>
      </Card>
      {canCompute && (
        <Card title="Lập bảng lương" className="mt-4">
          <ActionForm action={computePayrollAction.bind(null, null)} submitLabel="Tính lương" inline>
            <Field label="Kỳ lương"><input type="month" name="period" defaultValue={list.some((p) => p.period === lastPeriod) ? periodOf(today()) : lastPeriod} className={inputCls} /></Field>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
