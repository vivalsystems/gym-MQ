"use client";

import Link from "next/link";
import { useState } from "react";
import { money } from "@/lib/format";
import { searchMembers } from "@/lib/member-search";
import { ActionForm } from "@/components/action-form";
import type { MemberOption } from "@/components/member-select";
import { Field, inputCls } from "@/components/ui";
import { createReceiptAction } from "../actions";

export type DebtOption = { id: number; code: string; memberId: number; packageName: string; since: string; finalAmount: number; paid: number; debt: number };

const MAX_ROWS = 8;

/** Tìm khách, chọn gói còn nợ, nhập số tiền. Khách không còn nợ thì chỉ sang Đăng ký gói. */
export function ReceiptForm({ members, debts, assumed, canSell, requestKey }: {
  members: MemberOption[];
  debts: DebtOption[];
  /** Hội viên đang có phiếu giả định: đã tính là thu đủ nên không còn nợ (BR-37). */
  assumed: number[];
  canSell: boolean;
  requestKey: string;
}) {
  const [q, setQ] = useState("");
  const [value, setValue] = useState(0);
  const typed = q.trim() !== "";
  const found = typed ? searchMembers(members, q) : members;
  const byId = new Map(found.map((m) => [m.id, m]));
  const matched = debts.filter((d) => byId.has(d.memberId));
  const shown = matched.slice(0, MAX_ROWS);
  // Chỉ thu cho gói đang nhìn thấy; tìm ra đúng một gói thì chọn sẵn
  const picked = shown.find((d) => d.id === value) ?? (typed && matched.length === 1 && found.length === 1 ? matched[0] : undefined);
  const owing = new Set(debts.map((d) => d.memberId));
  const clear = typed ? found.filter((m) => !owing.has(m.id)) : [];

  return (
    <div className="space-y-4">
      <Field label="Khách nộp tiền">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ tên, số điện thoại hoặc mã hội viên" className={inputCls} />
      </Field>

      {shown.length > 0 && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-slate-700">{typed ? "Gói còn nợ" : "Các gói đang còn nợ, nợ lâu nhất xếp trước"}</legend>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {shown.map((d) => (
              <label key={d.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 has-checked:bg-brand-50">
                <input type="radio" name="goi" checked={picked?.id === d.id} onChange={() => setValue(d.id)} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-slate-800">{byId.get(d.memberId)!.fullName}</span> <span className="text-slate-500">{byId.get(d.memberId)!.phone}</span>
                  <span className="block text-xs text-slate-500">{d.code}, {d.packageName}, từ {d.since}. Đã thu {money(d.paid)} / {money(d.finalAmount)}</span>
                </span>
                <span className="font-medium whitespace-nowrap text-red-600 tabular-nums">Nợ {money(d.debt)}</span>
              </label>
            ))}
          </div>
          {matched.length > shown.length && <p className="mt-1 text-xs text-slate-500">Còn {matched.length - shown.length} gói nữa, gõ tên hoặc số điện thoại để tìm.</p>}
        </fieldset>
      )}
      {!typed && debts.length === 0 && <p className="text-sm text-slate-500">Không có khách nào còn nợ.</p>}

      {clear.length > 0 && (
        <div data-testid="het-no" className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          {clear.slice(0, MAX_ROWS).map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                <span className="font-medium text-slate-800">{m.fullName}</span> <span className="text-slate-500">{m.phone}</span>
                <span className="block text-xs text-slate-500">
                  {assumed.includes(m.id)
                    ? "Không còn nợ vì có phiếu giả định đã thu. Nhận tiền thật thì Kế toán hoặc Quản lý hủy phiếu đó trước, rồi lập phiếu mới."
                    : `Không còn nợ gói nào.${canSell ? " Khách mua gói mới thì thu tiền ngay khi đăng ký gói." : " Khách mua gói mới thì Lễ tân thu tiền khi đăng ký gói."}`}
                </span>
              </span>
              {assumed.includes(m.id) ? <Link href={`/members/${m.id}`} className="font-medium text-brand-700 hover:underline">Mở hồ sơ</Link>
                : canSell && <Link href={`/subscriptions/new?memberId=${m.id}`} className="font-medium text-brand-700 hover:underline">Đăng ký gói</Link>}
            </div>
          ))}
        </div>
      )}
      {typed && found.length === 0 && (
        <p role="status" className="text-sm text-amber-800">Không có hội viên nào khớp.{canSell && <> <Link href="/members/new" className="font-medium underline">Thêm hội viên mới</Link></>}</p>
      )}

      {picked && (
        <ActionForm key={picked.id} action={createReceiptAction.bind(null, picked.id)} submitLabel="Thu tiền và mở phiếu in" className="border-t pt-4">
          {/* BR-24: khóa chống gửi lặp */}
          <input type="hidden" name="requestKey" defaultValue={requestKey} />
          <p className="text-sm">Thu của <b>{byId.get(picked.memberId)!.fullName}</b>, {picked.packageName} ({picked.code})</p>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Số tiền (đồng)"><input name="amount" type="number" step={1000} defaultValue={picked.debt} className={inputCls} /></Field>
            <Field label="Phương thức">
              <select name="method" className={inputCls}><option value="CASH">Tiền mặt</option><option value="TRANSFER">Chuyển khoản</option><option value="CARD">Thẻ</option></select>
            </Field>
            <Field label="Ghi chú"><input name="note" className={inputCls} /></Field>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
