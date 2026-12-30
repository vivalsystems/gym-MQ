import type { Metadata } from "next";
import { Fragment } from "react";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { toDateInput, today } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import { POSITION_LABEL, ROLE_LABEL, type Role } from "@/lib/constants";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";
import type { Employee, User } from "@/generated/prisma/client";
import { saveAccount, saveEmployee } from "./actions";

function EmployeeFields({ e }: { e?: Employee }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Field label="Họ tên"><input name="fullName" defaultValue={e?.fullName} className={inputCls} /></Field>
      <Field label="Chức vụ">
        <select name="position" defaultValue={e?.position ?? "RECEPTIONIST"} className={inputCls}>
          {Object.entries(POSITION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="Giới tính">
        <select name="gender" defaultValue={e?.gender ?? ""} className={inputCls}><option value="">--</option><option value="M">Nam</option><option value="F">Nữ</option></select>
      </Field>
      <Field label="Điện thoại"><input name="phone" defaultValue={e?.phone ?? ""} className={inputCls} /></Field>
      <Field label="Email"><input name="email" defaultValue={e?.email ?? ""} className={inputCls} /></Field>
      <Field label="Ngày vào làm"><input type="date" name="startDate" defaultValue={toDateInput(e?.startDate ?? today())} className={inputCls} /></Field>
      <Field label="Lương cơ bản (đồng/tháng)"><input type="number" step={100000} name="baseSalary" defaultValue={e?.baseSalary} className={inputCls} /></Field>
      <Field label="Phụ cấp (đồng/tháng)"><input type="number" step={50000} name="allowance" defaultValue={e?.allowance ?? 0} className={inputCls} /></Field>
      <Field label="Trạng thái">
        <select name="status" defaultValue={e?.status ?? "ACTIVE"} className={inputCls}><option value="ACTIVE">Đang làm việc</option><option value="INACTIVE">Đã nghỉ</option></select>
      </Field>
    </div>
  );
}

function AccountFields({ u }: { u: User | null }) {
  return (
    <div className="grid gap-3 md:grid-cols-4">
      <Field label="Tên đăng nhập"><input name="username" defaultValue={u?.username} disabled={!!u} className={inputCls} /></Field>
      <Field label="Vai trò">
        <select name="role" defaultValue={u?.role ?? "RECEPTIONIST"} className={inputCls}>
          {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label={u ? "Mật khẩu mới (để trống nếu giữ)" : "Mật khẩu"}><input type="password" name="password" className={inputCls} /></Field>
      {u && (
        <Field label="Tình trạng"><select name="isActive" defaultValue={u.isActive ? "on" : "off"} className={inputCls}><option value="on">Hoạt động</option><option value="off">Khóa</option></select></Field>
      )}
    </div>
  );
}

export const metadata: Metadata = { title: "Nhân viên" };

export default async function EmployeesPage() {
  const session = await requireSession();
  const canWrite = (ACTION_ROLES.employeeWrite as readonly string[]).includes(session.role);
  const list = await db.employee.findMany({ include: { user: true }, orderBy: { code: "asc" } });
  return (
    <div>
      <PageHeader title="Nhân viên" subtitle={`${list.filter((e) => e.status === "ACTIVE").length} nhân viên đang làm việc`} />
      <Card>
        <Table head={["Mã", "Họ tên", "Chức vụ", "Ngày vào làm", "Lương cơ bản", "Phụ cấp", "Tài khoản", "Trạng thái"]}>
          {list.map((e) => (
            <Fragment key={e.id}>
            <tr>
              <td className={td}>{e.code}</td><td className={td}>{e.fullName}</td><td className={td}>{POSITION_LABEL[e.position]}</td>
              <td className={td}>{fmtDate(e.startDate)}</td><td className={tdNum}>{money(e.baseSalary)}</td><td className={tdNum}>{money(e.allowance)}</td>
              <td className={td}>{e.user ? <>{e.user.username} <span className="text-xs text-slate-500">({ROLE_LABEL[e.user.role as Role]}{e.user.isActive ? "" : ", khóa"})</span></> : <span className="text-slate-400">Chưa có</span>}</td>
              <td className={td}><Badge status={e.status}>{e.status === "ACTIVE" ? "Đang làm" : "Đã nghỉ"}</Badge></td>
            </tr>
            {canWrite && (
              <tr>
                <td className={td} colSpan={8}>
                  <details>
                    <summary className="cursor-pointer py-1 text-blue-700">Sửa {e.fullName}{e.user ? "" : ", tạo tài khoản đăng nhập"}</summary>
                    <div className="mt-2 max-w-3xl space-y-4 rounded border bg-slate-50 p-3">
                      <ActionForm action={saveEmployee.bind(null, e.id)}><EmployeeFields e={e} /></ActionForm>
                      <div className="border-t pt-3">
                        <div className="mb-2 text-sm font-semibold">Tài khoản đăng nhập</div>
                        <ActionForm action={saveAccount.bind(null, e.id)} submitLabel={e.user ? "Cập nhật tài khoản" : "Tạo tài khoản"}><AccountFields u={e.user} /></ActionForm>
                      </div>
                    </div>
                  </details>
                </td>
              </tr>
            )}
            </Fragment>
          ))}
        </Table>
      </Card>
      {canWrite && (
        <Card title="Thêm nhân viên" className="mt-4">
          <ActionForm action={saveEmployee.bind(null, null)} submitLabel="Thêm nhân viên" resetOnSuccess><EmployeeFields /></ActionForm>
        </Card>
      )}
    </div>
  );
}
