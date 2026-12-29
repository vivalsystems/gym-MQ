import type { Metadata } from "next";
import { Fragment } from "react";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { ACTION_ROLES } from "@/lib/permissions";
import { money } from "@/lib/format";
import { PACKAGE_TYPE_LABEL } from "@/lib/constants";
import { ALL_CLASSES, NO_CLASS, accessText, classIds } from "@/lib/package-access";
import { classTypeNames } from "@/lib/services/packages";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, PageHeader, Table, inputCls, td, tdNum } from "@/components/ui";
import type { Package } from "@/generated/prisma/client";
import { savePackage } from "./actions";

function PackageFields({ p, types }: { p?: Package; types: Map<number, string> }) {
  const mode = !p || p.classAccess === NO_CLASS ? NO_CLASS : p.classAccess === ALL_CLASSES ? ALL_CLASSES : "SOME";
  const chosen = classIds(p?.classAccess ?? NO_CLASS);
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
      <Field label="Tập tự do ở phòng tập">
        <select name="gymAccess" defaultValue={p && !p.gymAccess ? "off" : "on"} className={inputCls}>
          <option value="on">Có</option><option value="off">Không, chỉ học lớp nhóm</option>
        </select>
      </Field>
      <Field label="Lớp nhóm được học">
        <select name="classMode" defaultValue={mode} className={inputCls}>
          <option value={NO_CLASS}>Không gồm lớp nhóm</option><option value="SOME">Chỉ các lớp tích bên dưới</option><option value={ALL_CLASSES}>Mọi lớp nhóm</option>
        </select>
      </Field>
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm md:col-span-3">
        <legend className="mb-1 text-sm font-medium text-slate-700">Các lớp (khi chọn &quot;Chỉ các lớp tích bên dưới&quot;)</legend>
        {[...types].map(([id, name]) => (
          <label key={id} className="flex items-center gap-1.5"><input type="checkbox" name="classTypeIds" value={id} defaultChecked={chosen.includes(id)} className="h-4 w-4 accent-brand-600" />{name}</label>
        ))}
      </fieldset>
      <Field label="Mô tả" className="md:col-span-3"><input name="description" defaultValue={p?.description ?? ""} className={inputCls} /></Field>
    </div>
  );
}

export const metadata: Metadata = { title: "Gói tập" };

export default async function PackagesPage() {
  const session = await requireSession();
  const canWrite = (ACTION_ROLES.packageWrite as readonly string[]).includes(session.role);
  const [pkgs, types] = await Promise.all([
    db.package.findMany({ orderBy: { code: "asc" }, include: { _count: { select: { subscriptions: true } } } }),
    classTypeNames(),
  ]);
  return (
    <div>
      <PageHeader title="Gói tập" subtitle="Danh mục gói thời hạn và gói PT. Sửa quyền của gói chỉ áp dụng cho lượt bán sau, gói đã bán giữ nguyên." />
      <Card>
        <Table head={["Mã", "Tên gói", "Loại", "Quyền", "Thời hạn", "Số buổi", "Giá", "Đã bán", "Trạng thái"]}>
          {pkgs.map((p) => (
            <Fragment key={p.id}>
            <tr>
              <td className={td}>{p.code}</td><td className={td}>{p.name}</td><td className={td}>{PACKAGE_TYPE_LABEL[p.type]}</td><td className={td}>{accessText(p, types)}</td>
              <td className={td}>{p.durationDays} ngày</td><td className={td}>{p.sessions ?? ""}</td>
              <td className={tdNum}>{money(p.price)}</td><td className={tdNum}>{p._count.subscriptions}</td>
              <td className={td}><Badge tone={p.isActive ? "green" : "slate"}>{p.isActive ? "Đang bán" : "Ngừng bán"}</Badge></td>
            </tr>
            {canWrite && (
              <tr>
                <td className={td} colSpan={9}>
                  <details>
                    <summary className="cursor-pointer text-blue-700">Sửa {p.name}</summary>
                    <div className="mt-2 max-w-3xl rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <ActionForm action={savePackage.bind(null, p.id)}><PackageFields p={p} types={types} /></ActionForm>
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
        <Card title="Thêm gói mới" className="mt-4">
          <ActionForm action={savePackage.bind(null, null)} submitLabel="Thêm gói" resetOnSuccess><PackageFields types={types} /></ActionForm>
        </Card>
      )}
    </div>
  );
}
