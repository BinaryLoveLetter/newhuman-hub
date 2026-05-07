"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

interface ChartData {
  dailyActivity: { date: string; messages: number; tasks: number }[];
  followerTrend: { month: string; count: number }[];
  taskBreakdown: { completed: number; inProgress: number; failed: number };
}

const PIE_COLORS = ["#22c55e", "#f59e0b", "#ef4444"];
const BREAKDOWN_LABELS: Record<string, string> = {
  completed: "已完成",
  inProgress: "进行中",
  failed: "失败",
};

export function AnalyticsCharts({ data }: { data: ChartData }) {
  const pieData = Object.entries(data.taskBreakdown)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name: BREAKDOWN_LABELS[name] ?? name, value }));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">近30天活跃趋势</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.dailyActivity}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10 }}
                tickFormatter={(v: string) => v.slice(5)}
                className="text-muted-foreground"
              />
              <YAxis tick={{ fontSize: 10 }} className="text-muted-foreground" />
              <Tooltip
                contentStyle={{ borderRadius: "8px", fontSize: "12px" }}
                labelFormatter={(v: unknown) => `日期: ${String(v ?? "")}`}
              />
              <Bar dataKey="messages" fill="#3b82f6" radius={[2, 2, 0, 0]} name="消息" />
              <Bar dataKey="tasks" fill="#a855f7" radius={[2, 2, 0, 0]} name="任务" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">关注者增长趋势</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data.followerTrend}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} className="text-muted-foreground" />
              <YAxis tick={{ fontSize: 10 }} className="text-muted-foreground" />
              <Tooltip
                contentStyle={{ borderRadius: "8px", fontSize: "12px" }}
                labelFormatter={(v: unknown) => `${String(v ?? "")}月`}
              />
              <Line
                type="monotone"
                dataKey="count"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ r: 3 }}
                name="新增关注"
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {pieData.length > 0 && (
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm font-medium">任务状态分布</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                  nameKey="name"
                >
                  {pieData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: "8px", fontSize: "12px" }} />
                <Legend formatter={(value: string) => <span className="text-xs">{value}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
