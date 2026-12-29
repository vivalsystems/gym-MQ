import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { money } from "@/lib/format";
import { PACKAGE_TYPE_LABEL } from "@/lib/constants";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";
import type { Package } from "@/generated/prisma/client";
import { savePackage } from "./actions";

function PackageFields({ p }: { p?: Package }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Field label="Tên gói"><input name="name" defaultValue={p?.name} className={inputCls} /></Field>
      <Field label="Loại">
        <select name="type" defaultValue={p?.type ?? "MEMBERSHIP"} className={inputCls}>
          <option value="MEMBERSHIP">Gói thời hạn</option><option value="PT">Gói PT theo buổi</option>
        </select>
      </Field>
      <Field label="Giá niêm yết (đồng)"><input name="price" type="number" step={1000} defaultValue={p?.price} className={inputCls} /></Field>
      <Field label="Thời hạn (ngày)"><input name="durationDays" type="number" defaultValue={p?.durationDays} className={inputCls} /></Field>
      <Field label="Số buổi (gói PT)"><input name="sessions" type="number" defaultValue={p?.sessions ?? ""} className={inputCls} /></Field>
      <Field label="Trạng thái">
        <select name="isActive" defaultValue={p && !p.isActive ? "off" : "on"} className={inputCls}>
          <option value="on">Đang bán</option><option value="off">Ngừng bán</option>
        </select>
      </Field>
      <Field label="Mô tả" className="md:col-span-3"><input name="description" defaultValue={p?.description ?? ""} className={inputCls} /></Field>
    </div>
  );
}

export const metadata: Metadata = { title: "Gói tập" };

export default async function PackagesPage() {
  const session = await requireSession();
  const canWrite = (ACTION_ROLES.packageWrite as readonly string[]).includes(session.role);
  const pkgs = await db.package.findMany({ orderBy: { code: "asc" }, include: { _count: { select: { subscriptions: true } } } });
  return (
    <div>
      <PageHeader title="Gói tập" subtitle="Danh mục gói thời hạn và gói PT" />
      <Card>
        <Table head={["Mã", "Tên gói", "Loại", "Thời hạn", "Số buổi", "Giá", "Đã bán", "Trạng thái", ""]}>
          {pkgs.map((p) => (
            <tr key={p.id}>
              <td className={td}>{p.code}</td><td className={td}>{p.name}</td><td className={td}>{PACKAGE_TYPE_LABEL[p.type]}</td>
              <td className={td}>{p.durationDays} ngày</td><td className={td}>{p.sessions ?? ""}</td>
              <td className={tdNum}>{money(p.price)}</td><td className={tdNum}>{p._count.subscriptions}</td>
              <td className={td}><Badge tone={p.isActive ? "green" : "slate"}>{p.isActive ? "Đang bán" : "Ngừng bán"}</Badge></td>
              <td className={td}>
                {canWrite && (
                  <details>
                    <summary className="cursor-pointer text-blue-700">Sửa</summary>
                    <div className="mt-2 w-[640px] rounded border bg-slate-50 p-3">
                      <ActionForm action={savePackage.bind(null, p.id)}><PackageFields p={p} /></ActionForm>
                    </div>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      {canWrite && (
        <Card title="Thêm gói mới" className="mt-4">
          <ActionForm action={savePackage.bind(null, null)} submitLabel="Thêm gói" resetOnSuccess><PackageFields /></ActionForm>
        </Card>
      )}
    </div>
  );
}
