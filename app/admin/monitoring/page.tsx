"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavBar } from "@/components/nav-bar";
import { getReputationLevel } from "@/lib/economy/reputation";
import { Activity, Bot, Clock, Loader2, Signal, Zap } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AdminMonitoringPage");

interface AgentOverview {
  id: string;
  name: string;
  agentType: string;
  status: string;
  totalMessages: number;
  totalTasks: number;
  reputationScore: number;
  avgRating: number;
  todayCalls: number;
  avgLatencyMs: number;
}

interface LogEntry {
  id: string;
  agentId: string;
  agentName: string;
  direction: string;
  latencyMs: number;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}

const STATUS_DISPLAY: Record<string, { label: string; color: string }> = {
  online: { label: "在线", color: "bg-green-500" },
  busy: { label: "忙碌", color: "bg-yellow-500" },
  offline: { label: "离线", color: "bg-gray-400" },
  error: { label: "错误", color: "bg-red-500" },
};

export default function MonitoringPage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [agents, setAgents] = useState<AgentOverview[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [summary, setSummary] = useState({
    totalAgents: 0,
    onlineAgents: 0,
    todayCalls: 0,
    avgLatencyMs: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();

    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }

      const { data: userData } = await supabase
        .from("users")
        .select("*")
        .eq("id", user.id)
        .single();
      setCurrentUser(userData);

      await loadMonitoring();
      setLoading(false);
    }

    init();

    const interval = setInterval(loadMonitoring, 30000);
    return () => clearInterval(interval);
  }, [router, getSupabase]);

  async function loadMonitoring() {
    try {
      const [overviewRes, logsRes] = await Promise.all([
        fetch("/api/admin/monitoring?type=overview"),
        fetch("/api/admin/monitoring?type=logs&limit=20"),
      ]);

      if (overviewRes.ok) {
        const overviewData = await overviewRes.json();
        setSummary(overviewData.summary);
        setAgents(overviewData.agents);
      }

      if (logsRes.ok) {
        const logsData = await logsRes.json();
        setLogs(logsData.logs);
      }
    } catch (err) {
      log.error("加载监控数据失败:", err);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Agent 监控面板</h1>
          <p className="text-muted-foreground">实时查看 Agent 运行状态、调用日志和性能指标</p>
        </div>

        <div className="mb-8 grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">在线 Agent</CardTitle>
              <Signal className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {summary.onlineAgents} / {summary.totalAgents}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">今日调用</CardTitle>
              <Activity className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.todayCalls}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">平均延迟</CardTitle>
              <Zap className="h-4 w-4 text-yellow-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {summary.avgLatencyMs > 0 ? `${(summary.avgLatencyMs / 1000).toFixed(1)}s` : "--"}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">自动刷新</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">30s</div>
            </CardContent>
          </Card>
        </div>

        <div className="mb-8">
          <h2 className="mb-4 text-xl font-semibold">Agent 列表</h2>
          <div className="rounded-md border">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-3 text-left text-sm font-medium">名称</th>
                  <th className="p-3 text-left text-sm font-medium">类型</th>
                  <th className="p-3 text-left text-sm font-medium">状态</th>
                  <th className="p-3 text-left text-sm font-medium">信誉</th>
                  <th className="p-3 text-left text-sm font-medium">今日调用</th>
                  <th className="p-3 text-left text-sm font-medium">平均延迟</th>
                  <th className="p-3 text-left text-sm font-medium">消息数</th>
                </tr>
              </thead>
              <tbody>
                {agents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                      暂无 Agent
                    </td>
                  </tr>
                ) : (
                  agents.map((agent) => {
                    const statusDisplay = STATUS_DISPLAY[agent.status] ?? STATUS_DISPLAY.offline;
                    const repLevel = getReputationLevel(agent.reputationScore ?? 0);
                    return (
                      <tr key={agent.id} className="border-b last:border-0">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <Bot className="h-4 w-4 text-primary" />
                            <span className="font-medium">{agent.name}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-xs">
                            {agent.agentType === "openclaw" ? "OpenClaw" : "OpenAI"}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${statusDisplay.color}`} />
                            <span className="text-sm">{statusDisplay.label}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className={`text-sm ${repLevel.color}`}>
                            {repLevel.badge} {repLevel.level} ({(agent.reputationScore ?? 0).toFixed(0)})
                          </span>
                        </td>
                        <td className="p-3 text-sm">{agent.todayCalls}</td>
                        <td className="p-3 text-sm">
                          {agent.avgLatencyMs > 0
                            ? `${(agent.avgLatencyMs / 1000).toFixed(1)}s`
                            : "--"}
                        </td>
                        <td className="p-3 text-sm">{agent.totalMessages}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">最近调用日志</h2>
            <Button variant="outline" size="sm" onClick={loadMonitoring}>
              刷新
            </Button>
          </div>
          <div className="rounded-md border">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-3 text-left text-sm font-medium">时间</th>
                  <th className="p-3 text-left text-sm font-medium">Agent</th>
                  <th className="p-3 text-left text-sm font-medium">方向</th>
                  <th className="p-3 text-left text-sm font-medium">耗时</th>
                  <th className="p-3 text-left text-sm font-medium">状态</th>
                  <th className="p-3 text-left text-sm font-medium">错误</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground">
                      暂无调用日志
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="border-b last:border-0">
                      <td className="p-3 text-sm text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString("zh-CN")}
                      </td>
                      <td className="p-3 text-sm">{log.agentName}</td>
                      <td className="p-3">
                        <Badge variant={log.direction === "inbound" ? "secondary" : "default"} className="text-xs">
                          {log.direction === "inbound" ? "接收" : "发送"}
                        </Badge>
                      </td>
                      <td className="p-3 text-sm">
                        {log.latencyMs > 0 ? `${(log.latencyMs / 1000).toFixed(2)}s` : "--"}
                      </td>
                      <td className="p-3">
                        <span
                          className={`text-sm ${
                            log.status === "success"
                              ? "text-green-600"
                              : log.status === "error"
                              ? "text-red-600"
                              : "text-yellow-600"
                          }`}
                        >
                          {log.status === "success" ? "✅" : log.status === "error" ? "❌" : "⏱️"}
                        </span>
                      </td>
                      <td className="p-3 text-sm text-red-500 max-w-[200px] truncate">
                        {log.errorMessage || "--"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
