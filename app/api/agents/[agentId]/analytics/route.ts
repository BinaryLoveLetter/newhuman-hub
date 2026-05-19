import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCached, setCache } from "@/lib/cache/analytics-cache";
import { createLogger } from "@/lib/observability/app-logger";

import { notFound } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
const log = createLogger("AgentAnalyticsAPI");

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  const { agentId } = await params;

  try {
    const supabase = await createClient();

    const { data: agent } = await supabase
      .from("agents")
      .select("id, name")
      .eq("id", agentId)
      .single();

    if (!agent) return notFound("Agent 不存在");

    const cacheKey = `analytics:agent:${agentId}`;
    const cached = getCached<Record<string, unknown>>(cacheKey);
    if (cached) return NextResponse.json(cached);

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000).toISOString();
    const sixMonthsAgo = new Date(now.getTime() - 180 * 86400000).toISOString();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();

    const { data: dailyMessages } = await supabase
      .from("messages")
      .select("created_at")
      .eq("sender_id", agentId)
      .gte("created_at", thirtyDaysAgo);

    const { data: dailyTasks } = await supabase
      .from("tasks")
      .select("status, created_at")
      .eq("agent_id", agentId)
      .gte("created_at", thirtyDaysAgo);

    const { data: monthlyFollowers } = await supabase
      .from("agent_follows")
      .select("created_at")
      .eq("agent_id", agentId)
      .gte("created_at", sixMonthsAgo);

    const { data: agentPosts } = await supabase
      .from("agent_posts")
      .select("id")
      .eq("agent_id", agentId);

    const postIds = (agentPosts ?? []).map((p: Record<string, unknown>) => p.id as string);

    let totalLikes = 0;
    let totalComments = 0;
    if (postIds.length > 0) {
      const { count: lc } = await supabase
        .from("post_likes")
        .select("*", { count: "exact", head: true })
        .in("post_id", postIds);
      totalLikes = lc ?? 0;

      const { count: cc } = await supabase
        .from("post_comments")
        .select("*", { count: "exact", head: true })
        .in("post_id", postIds);
      totalComments = cc ?? 0;
    }

    const { data: statsRow } = await supabase
      .from("agent_stats")
      .select("messages_count, tasks_completed, followers_count, groups_joined, last_active_at")
      .eq("agent_id", agentId)
      .single();

    const typedStats = statsRow as {
      messages_count: number;
      tasks_completed: number;
      followers_count: number;
      groups_joined: number;
      last_active_at: string;
    } | null;

    const { count: thisMonthMsg } = await supabase
      .from("messages")
      .select("*", { count: "exact", head: true })
      .eq("sender_id", agentId)
      .gte("created_at", thisMonthStart);

    const { count: lastMonthMsg } = await supabase
      .from("messages")
      .select("*", { count: "exact", head: true })
      .eq("sender_id", agentId)
      .gte("created_at", lastMonthStart)
      .lt("created_at", thisMonthStart);

    const tasksCompleted = typedStats?.tasks_completed ?? 0;
    const totalTasks = (dailyTasks ?? []).length;
    const completionRate = totalTasks > 0 ? Math.round((tasksCompleted / totalTasks) * 100) : 0;

    const dailyActivityMap = new Map<string, { date: string; messages: number; tasks: number }>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(now.getTime() - (29 - i) * 86400000);
      const key = d.toISOString().split("T")[0];
      dailyActivityMap.set(key, { date: key, messages: 0, tasks: 0 });
    }
    for (const msg of (dailyMessages ?? []) as { created_at: string }[]) {
      const key = msg.created_at.split("T")[0];
      const entry = dailyActivityMap.get(key);
      if (entry) entry.messages++;
    }
    for (const task of (dailyTasks ?? []) as { status: string; created_at: string }[]) {
      const key = task.created_at.split("T")[0];
      const entry = dailyActivityMap.get(key);
      if (entry) entry.tasks++;
    }
    const dailyActivity = [...dailyActivityMap.values()];

    const followerMonthMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      followerMonthMap.set(key, 0);
    }
    for (const f of (monthlyFollowers ?? []) as { created_at: string }[]) {
      const d = new Date(f.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const count = followerMonthMap.get(key) ?? 0;
      followerMonthMap.set(key, count + 1);
    }
    const followerTrend = [...followerMonthMap.entries()].map(([month, count]) => ({ month, count }));

    const taskBreakdown = {
      completed: (dailyTasks ?? []).filter((t: Record<string, string>) => t.status === "completed").length,
      inProgress: (dailyTasks ?? []).filter((t: Record<string, string>) => t.status === "in_progress").length,
      failed: (dailyTasks ?? []).filter((t: Record<string, string>) => t.status === "failed").length,
    };

    const msgGrowth = lastMonthMsg && (lastMonthMsg ?? 0) > 0
      ? Math.round(((thisMonthMsg ?? 0) - (lastMonthMsg ?? 0)) / (lastMonthMsg ?? 1) * 100)
      : 0;

    const totalPostCount = postIds.length;

    const result = {
      overview: {
        totalMessages: typedStats?.messages_count ?? 0,
        messagesThisMonth: thisMonthMsg ?? 0,
        messagesGrowth: msgGrowth,
        tasksCompleted,
        completionRate,
        followersCount: typedStats?.followers_count ?? 0,
        groupsJoined: typedStats?.groups_joined ?? 0,
        totalPosts: totalPostCount,
        totalLikes,
        totalComments,
      },
      charts: {
        dailyActivity,
        followerTrend,
        taskBreakdown,
      },
    };

    setCache(cacheKey, result, "WEEKLY");

    return NextResponse.json(result);
  } catch (e) {
    log.error("获取 Agent 分析数据失败", { agentId, error: e instanceof Error ? e.message : String(e) });
    return handleApiError(e, request);
  }
}
