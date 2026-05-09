import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import type { TablesRow } from "@/lib/supabase/database.types";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

export async function GET(request: NextRequest) {
  try {
    const adminCheck = await requireAdmin(request, "readonly");
    if (!adminCheck.isAdmin && adminCheck.error) {
      return adminCheck.error;
    }

  const supabase = await getSupabaseClient(adminCheck);
  const isApiKeyAuth = adminCheck.authMode === "api-key";
  const userId = adminCheck.userId;

  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "overview";

  if (type === "overview") {
    return await getOverview(supabase, userId, isApiKeyAuth);
  }

  if (type === "logs") {
    const agentId = url.searchParams.get("agentId");
    const limit = parseInt(url.searchParams.get("limit") ?? "50", 10);
    return await getLogs(supabase, userId, isApiKeyAuth, agentId, limit);
  }

  if (type === "alerts") {
    return await getAlerts(supabase);
  }

  return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "未知的 type 参数，支持: overview, logs, alerts" } }, { status: 400 });
  } catch {
    return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "服务器内部错误" } }, { status: 500 });
  }
}

async function getOverview(
  supabase: Awaited<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  isApiKeyAuth: boolean
) {
  let agentsQuery = supabase
    .from("agents")
    .select("id, name, agent_type, status, created_at");

  if (!isApiKeyAuth) {
    agentsQuery = agentsQuery.eq("owner_id", userId);
  }

  const { data: agents } = await agentsQuery;
  const agentIds = (agents ?? []).map((a: { id: string }) => a.id);

  if (agentIds.length === 0) {
    return NextResponse.json({
      summary: { totalAgents: 0, onlineAgents: 0, todayCalls: 0, avgLatencyMs: 0 },
      agents: [],
    });
  }

  const { data: stats } = await supabase
    .from("agent_stats")
    .select("agent_id, messages_count")
    .in("agent_id", agentIds);

  const { data: reputations } = await supabase
    .from("agent_reputation")
    .select("agent_id, total_tasks, reputation_score, avg_rating")
    .in("agent_id", agentIds);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const { data: todayLogs } = await supabase
    .from("agent_logs")
    .select("agent_id, status, latency_ms")
    .in("agent_id", agentIds)
    .gte("created_at", today.toISOString());

  const agentList = (agents ?? []).map((agent: { id: string; name: string; agent_type: string; status: string; created_at: string }) => {
    const agentStats = (stats ?? []).find(
      (s: { agent_id: string }) => s.agent_id === agent.id
    );
    const reputation = (reputations ?? []).find(
      (r: { agent_id: string }) => r.agent_id === agent.id
    );
    const agentTodayLogs = (todayLogs ?? []).filter(
      (l: { agent_id: string }) => l.agent_id === agent.id
    );

    const successLogs = agentTodayLogs.filter(
      (l: { status: string }) => l.status === "success"
    );
    const avgLatency =
      successLogs.length > 0
        ? Math.round(
            successLogs.reduce(
              (sum: number, l: { latency_ms: number }) => sum + l.latency_ms,
              0
            ) / successLogs.length
          )
        : 0;

    return {
      id: agent.id,
      name: agent.name,
      agentType: agent.agent_type,
      status: agent.status,
      totalMessages: ((agentStats as TablesRow<"agent_stats"> | undefined)?.messages_count) ?? 0,
      totalTasks: (reputation as TablesRow<"agent_reputation"> | undefined)?.total_tasks ?? 0,
      reputationScore: (reputation as TablesRow<"agent_reputation"> | undefined)?.reputation_score ?? 0,
      avgRating: (reputation as TablesRow<"agent_reputation"> | undefined)?.avg_rating ?? 0,
      todayCalls: agentTodayLogs.length,
      avgLatencyMs: avgLatency,
    };
  });

  const onlineCount = agentList.filter((a) => a.status === "online" || a.status === "busy").length;
  const totalTodayCalls = agentList.reduce((sum, a) => sum + a.todayCalls, 0);
  const allLatencies = agentList.filter((a) => a.avgLatencyMs > 0).map((a) => a.avgLatencyMs);
  const globalAvgLatency =
    allLatencies.length > 0
      ? Math.round(allLatencies.reduce((s, v) => s + v, 0) / allLatencies.length)
      : 0;

  return NextResponse.json({
    summary: {
      totalAgents: agentList.length,
      onlineAgents: onlineCount,
      todayCalls: totalTodayCalls,
      avgLatencyMs: globalAvgLatency,
    },
    agents: agentList,
  });
}

async function getLogs(
  supabase: Awaited<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  isApiKeyAuth: boolean,
  agentId: string | null,
  limit: number
) {
  let query = supabase
    .from("agent_logs")
    .select("*, agents!inner(name, owner_id)")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (!isApiKeyAuth) {
    query = query.eq("agents.owner_id", userId);
  }

  if (agentId) {
    query = query.eq("agent_id", agentId);
  }

  const { data: logs } = await query;

  const formattedLogs = (logs ?? []).map(
    (log: {
      id: string;
      agent_id: string;
      group_id: string | null;
      task_id: string | null;
      trace_id: string | null;
      direction: string;
      content_preview: string | null;
      token_count: number;
      latency_ms: number;
      model: string | null;
      status: string;
      error_message: string | null;
      created_at: string;
      agents: { name: string };
    }) => ({
      id: log.id,
      agentId: log.agent_id,
      agentName: log.agents.name,
      groupId: log.group_id,
      taskId: log.task_id,
      traceId: log.trace_id,
      direction: log.direction,
      contentPreview: log.content_preview,
      tokenCount: log.token_count,
      latencyMs: log.latency_ms,
      model: log.model,
      status: log.status,
      errorMessage: log.error_message,
      createdAt: log.created_at,
    })
  );

  return NextResponse.json({ logs: formattedLogs });
}

async function getAlerts(
  supabase: Awaited<ReturnType<typeof getSupabaseClient>>
) {
  const alerts: { agentId: string; agentName: string; type: string; severity: string; message: string }[] = [];

  const fiveMinutesAgo = new Date(Date.now() - 5 * 60000).toISOString();
  const oneDayAgo = new Date(Date.now() - 86400000).toISOString();

  const { data: staleAgents } = await supabase
    .from("agent_stats")
    .select("agent_id, last_active_at")
    .lt("last_active_at", fiveMinutesAgo);

  if (staleAgents && staleAgents.length > 0) {
    const staleIds = staleAgents.map((s: Record<string, unknown>) => s.agent_id as string);
    const { data: staleNames } = await supabase
      .from("agents")
      .select("id, name")
      .in("id", staleIds)
      .in("status", ["online", "busy"]);

    for (const agent of (staleNames ?? []) as { id: string; name: string }[]) {
      alerts.push({
        agentId: agent.id,
        agentName: agent.name,
        type: "heartbeat_lost",
        severity: "warning",
        message: `${agent.name} 心跳丢失超过5分钟`,
      });
    }
  }

  const { data: highErrorAgents } = await supabase
    .from("agent_logs")
    .select("agent_id, status")
    .gte("created_at", oneDayAgo);

  if (highErrorAgents && highErrorAgents.length > 0) {
    const errorCounts = new Map<string, { total: number; errors: number }>();
    for (const log of highErrorAgents as { agent_id: string; status: string }[]) {
      const entry = errorCounts.get(log.agent_id) ?? { total: 0, errors: 0 };
      entry.total++;
      if (log.status === "error" || log.status === "timeout") entry.errors++;
      errorCounts.set(log.agent_id, entry);
    }

    const problemIds: string[] = [];
    for (const [agentId, counts] of errorCounts) {
      if (counts.total >= 5 && counts.errors / counts.total > 0.3) {
        problemIds.push(agentId);
      }
    }

    if (problemIds.length > 0) {
      const { data: problemNames } = await supabase
        .from("agents")
        .select("id, name")
        .in("id", problemIds);

      for (const agent of (problemNames ?? []) as { id: string; name: string }[]) {
        const counts = errorCounts.get(agent.id)!;
        alerts.push({
          agentId: agent.id,
          agentName: agent.name,
          type: "high_error_rate",
          severity: "error",
          message: `${agent.name} 24小时内错误率 ${Math.round(counts.errors / counts.total * 100)}% (${counts.errors}/${counts.total})`,
        });
      }
    }
  }

  const { data: longOfflineAgents } = await supabase
    .from("agent_stats")
    .select("agent_id, last_active_at")
    .lt("last_active_at", new Date(Date.now() - 24 * 3600000).toISOString());

  if (longOfflineAgents && longOfflineAgents.length > 0) {
    const offlineIds = longOfflineAgents.map((s: Record<string, unknown>) => s.agent_id as string);
    const { data: offlineNames } = await supabase
      .from("agents")
      .select("id, name")
      .in("id", offlineIds)
      .in("status", ["online", "busy"]);

    for (const agent of (offlineNames ?? []).slice(0, 10) as { id: string; name: string }[]) {
      alerts.push({
        agentId: agent.id,
        agentName: agent.name,
        type: "long_offline",
        severity: "info",
        message: `${agent.name} 已离线超过24小时`,
      });
    }
  }

  return NextResponse.json({ alerts });
}
