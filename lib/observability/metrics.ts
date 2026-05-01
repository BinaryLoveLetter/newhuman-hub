// ============================================================
// 指标收集模块 —— 记录和查询 Agent 运行指标
// 支持：延迟百分位、QPS、错误率、Token 消耗
// ============================================================

import { createClient } from "@/lib/supabase/server";
import { createLogger } from "./app-logger";

const log = createLogger("Metrics");

export interface LatencyPercentiles {
  p50: number;
  p90: number;
  p95: number;
  p99: number;
}

export interface AgentMetrics {
  agentId: string;
  agentName: string;
  totalCalls: number;
  successCalls: number;
  errorCalls: number;
  errorRate: number;
  avgLatencyMs: number;
  latencyPercentiles: LatencyPercentiles;
  totalTokens: number;
  avgTokensPerCall: number;
  callsPerHour: number;
}

export interface GlobalMetrics {
  totalAgents: number;
  onlineAgents: number;
  totalCalls: number;
  globalErrorRate: number;
  globalAvgLatencyMs: number;
  globalLatencyPercentiles: LatencyPercentiles;
  totalTokens: number;
  callsPerHour: number;
}

function calculatePercentiles(values: number[]): LatencyPercentiles {
  if (values.length === 0) {
    return { p50: 0, p90: 0, p95: 0, p99: 0 };
  }

  const sorted = [...values].sort((a, b) => a - b);

  const percentile = (p: number): number => {
    const idx = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[Math.max(0, idx)];
  };

  return {
    p50: percentile(50),
    p90: percentile(90),
    p95: percentile(95),
    p99: percentile(99),
  };
}

export class MetricsCollector {
  static async getAgentMetrics(
    agentId: string,
    timeRangeHours: number = 24
  ): Promise<AgentMetrics | null> {
    try {
      const supabase = await createClient();
      const since = new Date(Date.now() - timeRangeHours * 3600_000).toISOString();

      const { data: agent } = await supabase
        .from("agents")
        .select("id, name")
        .eq("id", agentId)
        .single();

      if (!agent) return null;

      const { data: logs } = await supabase
        .from("agent_logs")
        .select("status, latency_ms, token_count, created_at")
        .eq("agent_id", agentId)
        .gte("created_at", since);

      const allLogs = logs ?? [];
      const successLogs = allLogs.filter((l: { status: string }) => l.status === "success");
      const errorLogs = allLogs.filter((l: { status: string }) => l.status === "error");
      const latencies = successLogs
        .map((l: { latency_ms: number }) => l.latency_ms)
        .filter((v: number) => v > 0);
      const tokens = allLogs.map((l: { token_count: number }) => l.token_count);

      const avgLatency =
        latencies.length > 0
          ? Math.round(latencies.reduce((s: number, v: number) => s + v, 0) / latencies.length)
          : 0;

      const totalTokens = tokens.reduce((s: number, v: number) => s + v, 0);
      const hoursDiff = Math.max(timeRangeHours, 1);

      return {
        agentId,
        agentName: (agent as { name: string }).name,
        totalCalls: allLogs.length,
        successCalls: successLogs.length,
        errorCalls: errorLogs.length,
        errorRate: allLogs.length > 0 ? errorLogs.length / allLogs.length : 0,
        avgLatencyMs: avgLatency,
        latencyPercentiles: calculatePercentiles(latencies),
        totalTokens,
        avgTokensPerCall: allLogs.length > 0 ? Math.round(totalTokens / allLogs.length) : 0,
        callsPerHour: Math.round(allLogs.length / hoursDiff * 100) / 100,
      };
    } catch (err) {
      log.error("获取 Agent 指标失败", err, { agentId });
      return null;
    }
  }

  static async getGlobalMetrics(timeRangeHours: number = 24): Promise<GlobalMetrics> {
    try {
      const supabase = await createClient();
      const since = new Date(Date.now() - timeRangeHours * 3600_000).toISOString();

      const { count: totalAgents } = await supabase
        .from("agents")
        .select("*", { count: "exact", head: true });

      const { count: onlineAgents } = await supabase
        .from("agents")
        .select("*", { count: "exact", head: true })
        .in("status", ["online", "busy"]);

      const { data: allLogs } = await supabase
        .from("agent_logs")
        .select("status, latency_ms, token_count")
        .gte("created_at", since);

      const logs = allLogs ?? [];
      const successLogs = logs.filter((l: { status: string }) => l.status === "success");
      const errorLogs = logs.filter((l: { status: string }) => l.status === "error");
      const latencies = successLogs
        .map((l: { latency_ms: number }) => l.latency_ms)
        .filter((v: number) => v > 0);
      const tokens = logs.map((l: { token_count: number }) => l.token_count);

      const avgLatency =
        latencies.length > 0
          ? Math.round(latencies.reduce((s: number, v: number) => s + v, 0) / latencies.length)
          : 0;

      const totalTokens = tokens.reduce((s: number, v: number) => s + v, 0);
      const hoursDiff = Math.max(timeRangeHours, 1);

      return {
        totalAgents: totalAgents ?? 0,
        onlineAgents: onlineAgents ?? 0,
        totalCalls: logs.length,
        globalErrorRate: logs.length > 0 ? errorLogs.length / logs.length : 0,
        globalAvgLatencyMs: avgLatency,
        globalLatencyPercentiles: calculatePercentiles(latencies),
        totalTokens,
        callsPerHour: Math.round(logs.length / hoursDiff * 100) / 100,
      };
    } catch (err) {
      log.error("获取全局指标失败", err);
      return {
        totalAgents: 0,
        onlineAgents: 0,
        totalCalls: 0,
        globalErrorRate: 0,
        globalAvgLatencyMs: 0,
        globalLatencyPercentiles: { p50: 0, p90: 0, p95: 0, p99: 0 },
        totalTokens: 0,
        callsPerHour: 0,
      };
    }
  }
}
