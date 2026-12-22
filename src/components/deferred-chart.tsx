"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const vnd = (v: number) => new Intl.NumberFormat("vi-VN").format(v);
const million = (v: number) => `${Math.round(v / 100_000) / 10} tr`;

/** BR-30: tiền thu và doanh thu thực hiện từng tháng (cùng đơn vị, một trục). */
export function CashVsEarnedChart({ data }: { data: { label: string; cash: number; earned: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ left: 8, right: 8 }} barGap={2}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
        <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} />
        <YAxis tickFormatter={million} fontSize={12} width={56} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v) => `${vnd(Number(v))} đ`} cursor={{ fill: "#f1f5f9" }} />
        <Legend
          itemSorter={(i) => (i.dataKey === "cash" ? 0 : 1)}
          iconType="circle"
          wrapperStyle={{ fontSize: 13 }}
          formatter={(v) => <span className="text-slate-600">{v}</span>}
        />
        <Bar dataKey="cash" name="Thực thu" fill="#2563eb" radius={[4, 4, 0, 0]} />
        <Bar dataKey="earned" name="Doanh thu thực hiện" fill="#ea580c" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
