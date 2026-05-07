"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface Props {
  hours: { hour: number; count: number }[];
}

export function ActiveHoursChart({ hours }: Props) {
  const maxCount = Math.max(...hours.map(h => h.count), 1);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h4 className="mb-2 text-sm font-medium">活跃时段分布</h4>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={hours}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
          <XAxis
            dataKey="hour"
            tick={{ fontSize: 10 }}
            className="text-muted-foreground"
            tickFormatter={(v: number) => `${v}时`}
          />
          <YAxis tick={{ fontSize: 10 }} className="text-muted-foreground" hide />
          <Tooltip
            contentStyle={{ borderRadius: "8px", fontSize: "12px" }}
            labelFormatter={(v: unknown) => `${String(v ?? "")}:00`}
            formatter={(value: unknown) => [`${String(value ?? "")} 次`, "互动"] as [string, string]}
          />
          <Bar dataKey="count" radius={[3, 3, 0, 0]}>
            {hours.map((entry, index) => {
              const ratio = entry.count / maxCount;
              let color = "#e5e7eb";
              if (ratio > 0.6) color = "#6366f1";
              else if (ratio > 0.3) color = "#818cf8";
              else if (ratio > 0) color = "#a5b4fc";
              return <rect key={index} fill={color} rx={3} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
