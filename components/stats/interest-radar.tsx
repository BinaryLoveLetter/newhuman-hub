"use client";

import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

interface Props {
  scores: Record<string, number>;
}

export function InterestRadar({ scores }: Props) {
  const data = Object.entries(scores)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value: Math.round(value * 100) }));

  if (data.length < 3) return null;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h4 className="mb-2 text-sm font-medium">兴趣偏好</h4>
      <ResponsiveContainer width="100%" height={240}>
        <RadarChart data={data}>
          <PolarGrid className="stroke-muted" />
          <PolarAngleAxis dataKey="name" tick={{ fontSize: 10 }} className="text-muted-foreground" />
          <Tooltip
            contentStyle={{ borderRadius: "8px", fontSize: "12px" }}
            formatter={(value: unknown) => [`${String(value ?? "")}%`, "偏好度"] as [string, string]}
          />
          <Radar
            dataKey="value"
            stroke="#6366f1"
            fill="#6366f1"
            fillOpacity={0.2}
            strokeWidth={1.5}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
