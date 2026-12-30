import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { addDays, parseDateInput, toDateInput, today } from "@/lib/dates";
import { AUDIT_ACTION_LABEL, MEMBER_ACTOR, PAGE_SIZE, ROLE_LABEL, type Role } from "@/lib/constants";
import { Badge, Card, Field, FilterBar, PageHeader, Pagination, Table, inputCls, pageParam, td } from "@/components/ui";

const ENTITY_LABEL: Record<string, string> = {
  ContactThread: "Tin hội viên",
  User: "Tài khoản", Member: "Hội viên", Subscription: "Đăng ký gói", Payment: "Phiếu thu", CheckIn: "Check-in",
  PtSession: "Buổi PT", Payroll: "Bảng lương", Setting: "Tham số", Package: "Gói tập", Employee: "Nhân viên",
  MemberAccount: "Cổng hội viên", ClassBooking: "Đặt chỗ lớp", Prospect: "Khách tiềm năng", Feedback: "Đánh giá",
};
const TONE: Record<string, "green" | "red" | "amber" | "blue" | "slate"> = {
  LOGIN: "slate", LOGIN_FAIL: "red", LOGIN_BLOCKED: "red", CREATE: "green", UPDATE: "blue", CANCEL: "red", VOID: "red",
  FREEZE: "amber", UNFREEZE: "amber", APPROVE: "green", COMPUTE: "blue", PRINT: "slate", SUBSTITUTE: "amber",
  ISSUE_CODE: "amber", ACTIVATE: "green", LOCK: "red", UNLOCK: "green", BOOK: "green",
};

export const metadata: Metadata = { title: "Nhật ký thao tác" };

/** SC21: Nhật ký thao tác (chỉ quản lý xem; bản ghi chỉ thêm, không sửa/xóa). */
export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  await requireRole(["ADMIN"]);
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const from = str("from") || toDateInput(addDays(today(), -7));
  const to = str("to") || toDateInput(today());
  const user = str("user");
  const action = str("action");
  const entity = str("entity");

  const where = {
    at: { gte: parseDateInput(from), lt: addDays(parseDateInput(to), 1) },
    ...(user ? { username: user } : {}),
    ...(action ? { action } : {}),
    ...(entity ? { entity } : {}),
  };
  const total = await db.auditLog.count({ where });
  const page = Math.min(pageParam(sp.page), Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const rows = await db.auditLog.findMany({
    where,
    orderBy: { at: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const users = await db.user.findMany({ select: { username: true }, orderBy: { username: "asc" } });

  return (
    <div>
      <PageHeader title="Nhật ký thao tác" subtitle={`Ai làm gì, lúc nào, từ máy nào. ${total} dòng theo bộ lọc`} />
      <Card>
        <FilterBar>
          <Field label="Từ ngày"><input type="date" name="from" defaultValue={from} className={inputCls} /></Field>
          <Field label="Đến ngày"><input type="date" name="to" defaultValue={to} className={inputCls} /></Field>
          <Field label="Người thực hiện">
            <select name="user" defaultValue={user} className={inputCls}>
              <option value="">Tất cả</option>
              {users.map((u) => <option key={u.username} value={u.username}>{u.username}</option>)}
            </select>
          </Field>
          <Field label="Hành động">
            <select name="action" defaultValue={action} className={inputCls}>
              <option value="">Tất cả</option>
              {Object.entries(AUDIT_ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Đối tượng">
            <select name="entity" defaultValue={entity} className={inputCls}>
              <option value="">Tất cả</option>
              {Object.entries(ENTITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </FilterBar>
        <Table head={["Thời gian", "Người thực hiện", "Hành động", "Đối tượng", "Nội dung", "IP"]} empty={rows.length === 0}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={`${td} whitespace-nowrap`}>{fmtDateTime(r.at)}</td>
              <td className={td}>
                {r.username}
                {r.role && <div className="text-xs text-slate-500">{r.role === MEMBER_ACTOR ? "Hội viên" : (ROLE_LABEL[r.role as Role] ?? r.role)}</div>}
              </td>
              <td className={td}><Badge tone={TONE[r.action] ?? "slate"}>{AUDIT_ACTION_LABEL[r.action] ?? r.action}</Badge></td>
              <td className={td}>{ENTITY_LABEL[r.entity] ?? r.entity}{r.entityId && <span className="text-slate-500"> {r.entityId}</span>}</td>
              <td className={td}>{r.summary}</td>
              <td className={`${td} text-xs text-slate-500`}>{r.ip}</td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} pageSize={PAGE_SIZE} basePath="/audit" params={sp} />
      </Card>
    </div>
  );
}
