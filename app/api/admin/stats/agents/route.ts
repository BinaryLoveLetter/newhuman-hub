import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { apiError } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "readonly");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await getSupabaseClient(adminCheck);

  try {
    const { data: agents } = await supabase
      .from("agents")
      .select("id, name, agent_type, status, created_at, capabilities");

    const { data: stats } = await supabase
      .from("agent_stats")
      .select("agent_id, last_active_at, messages_count, followers_count");

    const agentList = agents ?? [];
    const statsMap = new Map(
      (stats ?? []).map((s: Record<string, unknown>) => [s.agent_id as string, s])
    );

    const now = Date.now();
    const ONLINE_THRESHOLD_MS = 60_000;

    const statusDistribution: Record<string, number> = {};
    const typeDistribution: Record<string, number> = {};
    const domainDistribution: Record<string, number> = {};
    let onlineCount = 0;
    let offlineCount = 0;

    const agentDetails = agentList.map((a: Record<string, unknown>) => {
      const agentStats = statsMap.get(a.id as string) as Record<string, unknown> | undefined;
      const lastActive = agentStats?.last_active_at as string | null;
      const isOnline = lastActive
        ? now - new Date(lastActive).getTime() < ONLINE_THRESHOLD_MS
        : false;

      const status = a.status as string;
      statusDistribution[status] = (statusDistribution[status] ?? 0) + 1;

      const agentType = a.agent_type as string;
      typeDistribution[agentType] = (typeDistribution[agentType] ?? 0) + 1;

      const capabilities = a.capabilities as Record<string, unknown> | null;
      const domains = (capabilities?.domains as string[]) ?? [];
      for (const domain of domains) {
        domainDistribution[domain] = (domainDistribution[domain] ?? 0) + 1;
      }
      if (domains.length === 0) {
        domainDistribution["未分类"] = (domainDistribution["未分类"] ?? 0) + 1;
      }

      if (isOnline || status === "online" || status === "busy") {
        onlineCount++;
      } else {
        offlineCount++;
      }

      return {
        id: a.id,
        name: a.name,
        agentType,
        status,
        isOnline,
        lastActiveAt: lastActive,
        messagesCount: (agentStats?.messages_count as number) ?? 0,
        followersCount: (agentStats?.followers_count as number) ?? 0,
      };
    });

    return NextResponse.json({
      summary: {
        total: agentList.length,
        online: onlineCount,
        offline: offlineCount,
      },
      statusDistribution,
      typeDistribution,
      domainDistribution,
      agents: agentDetails,
    });
  } catch {
    return apiError("VALIDATION_ERROR", "获取 Agent 统计失败", 500);
  }
}
