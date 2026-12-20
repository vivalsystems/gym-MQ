"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const vnd = (v: number) => new Intl.NumberFormat("vi-VN").format(v);
const million = (v: number) => `${Math.round(v / 100_000) / 10} tr`;

export function RevenueChart({ data }: { data: { label: string; revenue: number; contract: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ left: 8, right: 8 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" fontSize={12} />
        <YAxis tickFormatter={million} fontSize={12} width={56} />
        <Tooltip formatter={(v) => `${vnd(Number(v))} đ`} />
        <Legend />
        <Bar dataKey="revenue" name="Thực thu" fill="#2563eb" radius={[3, 3, 0, 0]} />
        <Bar dataKey="contract" name="Giá trị đăng ký mới" fill="#94a3b8" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CountChart({ data, xKey, name }: { data: Record<string, string | number>[]; xKey: string; name: string }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey={xKey} fontSize={12} />
        <YAxis allowDecimals={false} fontSize={12} width={36} />
        <Tooltip />
        <Bar dataKey="count" name={name} fill="#0d9488" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
