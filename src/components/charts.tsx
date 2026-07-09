"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface TrendPoint {
  month: string;
  revenue: string;
  expenses: string;
}

export function RevenueTrendChart({ data }: { data: TrendPoint[] }) {
  const points = data.map((point) => ({
    month: point.month.slice(5),
    Revenue: Number(point.revenue),
    Expenses: Number(point.expenses),
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#94a3b8" />
        <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" width={56} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Revenue" fill="#0d9488" radius={[3, 3, 0, 0]} />
        <Bar dataKey="Expenses" fill="#f59e0b" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

interface BreakdownSlice {
  category: string;
  color: string;
  amount: string;
}

export function ExpenseBreakdownChart({ data }: { data: BreakdownSlice[] }) {
  const slices = data.map((slice) => ({ name: slice.category, value: Number(slice.amount), color: slice.color }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={slices} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={2}>
          {slices.map((slice) => (
            <Cell key={slice.name} fill={slice.color} />
          ))}
        </Pie>
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
