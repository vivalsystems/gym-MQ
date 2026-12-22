"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const ORDER = ["renewed", "lost", "pending"];

/** Hội viên đến hạn theo tháng, tách theo kết quả (BR-29). Số liệu chi tiết ở bảng bên dưới biểu đồ. */
export function RenewalChart({ data }: { data: { label: string; renewed: number; lost: number; pending: number }[] }) {
  const seg = { stackId: "due", stroke: "#ffffff", strokeWidth: 2, maxBarSize: 48 };
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 0, right: 8 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
        <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} />
        <YAxis allowDecimals={false} fontSize={12} width={36} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: "#f1f5f9" }} itemStyle={{ color: "#334155" }} />
        <Legend
          itemSorter={(i) => ORDER.indexOf(String(i.dataKey))}
          iconType="circle"
          wrapperStyle={{ fontSize: 13 }}
          formatter={(v) => <span className="text-slate-600">{v}</span>}
        />
        <Bar dataKey="renewed" name="Đã gia hạn" fill="#2563eb" {...seg} />
        <Bar dataKey="lost" name="Không gia hạn" fill="#ea580c" {...seg} />
        <Bar dataKey="pending" name="Đang chờ" fill="#cbd5e1" {...seg} />
      </BarChart>
    </ResponsiveContainer>
  );
}
