import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES, isOwnPayrollOnly } from "@/lib/permissions";
import { periodRange } from "@/lib/dates";
import { getNumber } from "@/lib/settings";
import { fmtPeriod, money, num } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/constants";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, Table, td, tdNum } from "@/components/ui";
import { approvePayrollAction, computePayrollAction } from "../actions";

export async function generateMetadata({ params }: PageProps<"/payroll/[period]">): Promise<Metadata> {
  const { period } = await params;
  return { title: /^\d{4}-\d{2}$/.test(period) ? `Bảng lương ${fmtPeriod(period)}` : "Không tìm thấy" };
}

export default async function PayrollDetailPage({ params }: PageProps<"/payroll/[period]">) {
  const session = await requireSession();
  const { period } = await params;
  // BR-21, BR-25: HLV và nhân viên kinh doanh chỉ thấy dòng lương của mình
  const mineOnly = isOwnPayrollOnly(session.role);
  const p = await db.payroll.findUnique({
    where: { period },
    include: {
      items: {
        where: mineOnly ? { employeeId: session.employeeId ?? -1 } : undefined,
        include: { employee: true },
        orderBy: { employee: { code: "asc" } },
      },
    },
  });
  if (!p) notFound();
  const { lastDay } = periodRange(period);
  const [bonus, deduct] = await Promise.all([getNumber("ATTENDANCE_BONUS", lastDay), getNumber("ATTENDANCE_BONUS_DEDUCT_PER_LATE", lastDay)]);
  const sum = (k: "salaryByDays" | "allowance" | "saleCommission" | "ptCommission" | "attendanceBonus" | "netPay") => p.items.reduce((s, i) => s + i[k], 0);
  const has = (r: readonly string[]) => r.includes(session.role);
  return (
    <div>
      <PageHeader
        title={`${mineOnly ? "Phiếu lương" : "Bảng lương"} tháng ${fmtPeriod(period)}`}
        subtitle={`Ngày công chuẩn ${p.standardDays}. Thưởng chuyên cần tối đa ${money(bonus)}, giảm ${money(deduct)} mỗi lần đi muộn, bằng 0 nếu có ngày vắng.`}
        actions={<div className="flex items-center gap-2">
          <Badge status={p.status}>{p.status === "APPROVED" ? "Đã duyệt" : "Bản nháp"}</Badge>
          {p.status === "DRAFT" && has(ACTION_ROLES.payrollCompute) && <ActionForm action={computePayrollAction.bind(null, period)} submitLabel="Tính lại" variant="secondary" inline>{null}</ActionForm>}
          {p.status === "DRAFT" && has(ACTION_ROLES.payrollApprove) && <ActionForm action={approvePayrollAction.bind(null, period)} submitLabel="Duyệt bảng lương" confirm="Duyệt xong sẽ khóa bảng lương. Tiếp tục?" inline>{null}</ActionForm>}
        </div>}
      />
      <Card>
        <Table head={["Mã", "Họ tên", "Chức vụ", "Lương cơ bản", "Ngày công", "Lương theo công", "Phụ cấp", "HH bán gói", "HH PT", "Số lần muộn", "Thưởng CC", "Thực lĩnh"]} dense>
          {p.items.map((i) => (
            <tr key={i.id}>
              <td className={td}>{i.employee.code}</td><td className={`${td} whitespace-nowrap`}>{i.employee.fullName}</td><td className={`${td} whitespace-nowrap`}>{POSITION_LABEL[i.employee.position]}</td>
              <td className={tdNum}>{num(i.baseSalary)}</td><td className={tdNum}>{i.workDays}</td><td className={tdNum}>{num(i.salaryByDays)}</td>
              <td className={tdNum}>{num(i.allowance)}</td><td className={tdNum}>{num(i.saleCommission)}</td><td className={tdNum}>{num(i.ptCommission)}</td>
              <td className={tdNum}>{i.lateCount}</td><td className={tdNum}>{num(i.attendanceBonus)}</td>
              <td className={`${tdNum} font-semibold`}>{num(i.netPay)}</td>
            </tr>
          ))}
          {!mineOnly && <tr className="font-semibold">
            <td className={td} colSpan={5}>Tổng cộng (đồng)</td>
            <td className={tdNum}>{num(sum("salaryByDays"))}</td><td className={tdNum}>{num(sum("allowance"))}</td>
            <td className={tdNum}>{num(sum("saleCommission"))}</td><td className={tdNum}>{num(sum("ptCommission"))}</td><td />
            <td className={tdNum}>{num(sum("attendanceBonus"))}</td><td className={tdNum}>{num(sum("netPay"))}</td>
          </tr>}
        </Table>
        <p className="mt-3 text-xs text-slate-500">
          Thực lĩnh = Lương cơ bản × min(Ngày công, Ngày công chuẩn) ÷ Ngày công chuẩn + Phụ cấp + Hoa hồng bán gói + Hoa hồng PT + Thưởng chuyên cần.
          Không trừ tiền khi đi muộn (BLLĐ 2019, Điều 127 khoản 2).
        </p>
      </Card>
    </div>
  );
}
