// ============================================================
// 管理员日志查询 API —— 查询 Agent 调用日志和指标
// 支持：分页、按 Agent/状态/时间范围筛选、指标聚合
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { MetricsCollector } from "@/lib/observability/metrics";
import { getSupabaseClient, type HubSupabaseClient } from "@/lib/supabase/client-helper";

import { validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function GET(request: NextRequest) {
  try {
    const adminCheck = await requireAdmin(request, "readonly");
    if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await getSupabaseClient(adminCheck);
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "logs";

  if (type === "logs") {
    return await getLogs(supabase, url);
  }

  if (type === "metrics") {
    return await getMetrics(url);
  }

  if (type === "trace") {
    return await getTraceLogs(supabase, url);
  }

  return validationError("未知的 type 参数，可选: logs | metrics | trace");
  } catch (err) {
    return handleApiError(err, request);
  }
}

async function getLogs(
  supabase: Awaited<ReturnType<typeof getSupabaseClient>>,
  url: URL
) {
  const agentId = url.searchParams.get("agentId");
  const status = url.searchParams.get("status");
  const direction = url.searchParams.get("direction");
  const since = url.searchParams.get("since");
  const until = url.searchParams.get("until");
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const pageSize = Math.min(200, Math.max(1, parseInt(url.searchParams.get("pageSize") ?? "50", 10)));

  let query = supabase
    .from("agent_logs")
    .select("*, agents(name, agent_type)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (agentId) query = query.eq("agent_id", agentId);
  if (status) query = query.eq("status", status);
  if (direction) query = query.eq("direction", direction);
  if (since) query = query.gte("created_at", since);
  if (until) query = query.lte("created_at", until);

  const { data: logs, count } = await query;

  const formattedLogs = (logs ?? []).map(
    (log: Record<string, unknown>) => ({
      id: log.id,
      agentId: log.agent_id,
      agentName: (log.agents as Record<string, unknown> | null)?.name ?? "",
      agentType: (log.agents as Record<string, unknown> | null)?.agent_type ?? "",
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

  return NextResponse.json({
    logs: formattedLogs,
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / pageSize),
    },
  });
}

async function getMetrics(url: URL) {
  const agentId = url.searchParams.get("agentId");
  const hours = parseInt(url.searchParams.get("hours") ?? "24", 10);

  if (agentId) {
    const metrics = await MetricsCollector.getAgentMetrics(agentId, hours);
    if (!metrics) {
      return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
    }
    return NextResponse.json({ metrics });
  }

  const globalMetrics = await MetricsCollector.getGlobalMetrics(hours);
  return NextResponse.json({ metrics: globalMetrics });
}

async function getTraceLogs(
  supabase: HubSupabaseClient,
  url: URL
) {
  const traceId = url.searchParams.get("traceId");
  if (!traceId) {
    return NextResponse.json({ error: "缺少 traceId 参数" }, { status: 400 });
  }

  const { data: logs } = await supabase
    .from("agent_logs")
    .select("*, agents(name)")
    .eq("trace_id", traceId)
    .order("created_at", { ascending: true });

  return NextResponse.json({
    traceId,
    spans: (logs ?? []).map((log: Record<string, unknown>) => ({
      id: log.id,
      agentId: log.agent_id,
      agentName: (log.agents as Record<string, unknown> | null)?.name ?? "",
      direction: log.direction,
      contentPreview: log.content_preview,
      latencyMs: log.latency_ms,
      tokenCount: log.token_count,
      status: log.status,
      errorMessage: log.error_message,
      createdAt: log.created_at,
    })),
  });
}
