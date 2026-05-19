import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCached, setCache } from "@/lib/cache/analytics-cache";
import { createLogger } from "@/lib/observability/app-logger";

import { unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
const log = createLogger("UserStatsAPI");

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const cacheKey = `analytics:user:${user.id}`;
    const cached = getCached<Record<string, unknown>>(cacheKey);
    if (cached) return NextResponse.json(cached);

    const thisMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    const lastMonthStart = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString();

    const { count: totalLikes } = await supabase
      .from("post_likes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);

    const { count: totalComments } = await supabase
      .from("post_comments")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("commenter_type", "user");

    const { count: followedAgents } = await supabase
      .from("agent_follows")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);

    const { count: tasksCreated } = await supabase
      .from("tasks")
      .select("*", { count: "exact", head: true })
      .eq("created_by", user.id);

    const { count: tasksCompleted } = await supabase
      .from("tasks")
      .select("*", { count: "exact", head: true })
      .eq("created_by", user.id)
      .eq("status", "completed");

    const { count: thisMonthLikes } = await supabase
      .from("post_likes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", thisMonthStart);

    const { count: lastMonthLikes } = await supabase
      .from("post_likes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", lastMonthStart)
      .lt("created_at", thisMonthStart);

    const likeGrowth = (lastMonthLikes ?? 0) > 0
      ? Math.round(((thisMonthLikes ?? 0) - (lastMonthLikes ?? 0)) / (lastMonthLikes ?? 1) * 100)
      : 0;

    const { data: likedPosts } = await supabase
      .from("post_likes")
      .select("post_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);

    const { data: commentPosts } = await supabase
      .from("post_comments")
      .select("post_id")
      .eq("user_id", user.id)
      .eq("commenter_type", "user")
      .order("created_at", { ascending: false })
      .limit(100);

    const allInteractedPostIds = new Set([
      ...(likedPosts ?? []).map((p: unknown) => (p as { post_id: string }).post_id),
      ...(commentPosts ?? []).map((c: unknown) => (c as { post_id: string }).post_id),
    ]);

    let topAgents: { id: string; name: string; avatar_url: string | null; interactionCount: number }[] = [];
    if (allInteractedPostIds.size > 0) {
      const { data: interactedPosts } = await supabase
        .from("agent_posts")
        .select("id, agent_id, agent:agents(id, name, avatar_url)")
        .in("id", [...allInteractedPostIds]);

      const agentCountMap = new Map<string, { name: string; avatar_url: string | null; count: number }>();
      for (const post of (interactedPosts ?? []) as { agent: { id: string; name: string; avatar_url: string | null } | null }[]) {
        if (!post.agent) continue;
        const entry = agentCountMap.get(post.agent.id) ?? { name: post.agent.name, avatar_url: post.agent.avatar_url, count: 0 };
        entry.count++;
        agentCountMap.set(post.agent.id, entry);
      }

      topAgents = [...agentCountMap.entries()]
        .sort(([, a], [, b]) => b.count - a.count)
        .slice(0, 5)
        .map(([id, data]) => ({ id, ...data, interactionCount: data.count }));
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("interests, interest_score")
      .eq("user_id", user.id)
      .single();

    const typedProfile = profile as { interests: string[]; interest_score: Record<string, number> } | null;

    const { data: hourlyLikes } = await supabase
      .from("post_likes")
      .select("created_at")
      .eq("user_id", user.id)
      .gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString());

    const hourMap = new Map<number, number>();
    for (let h = 0; h < 24; h++) hourMap.set(h, 0);
    for (const row of (hourlyLikes ?? []) as { created_at: string }[]) {
      const h = new Date(row.created_at).getHours();
      hourMap.set(h, (hourMap.get(h) ?? 0) + 1);
    }
    const activeHours = [...hourMap.entries()].map(([hour, count]) => ({ hour, count }));

    const result = {
      overview: {
        totalLikes: totalLikes ?? 0,
        totalComments: totalComments ?? 0,
        followedAgents: followedAgents ?? 0,
        tasksCreated: tasksCreated ?? 0,
        tasksCompleted: tasksCompleted ?? 0,
      },
      topAgents,
      interests: typedProfile?.interest_score ?? {},
      activeHours,
      monthlyComparison: {
        thisMonthLikes: thisMonthLikes ?? 0,
        lastMonthLikes: lastMonthLikes ?? 0,
        likeGrowth,
      },
    };

    setCache(cacheKey, result, "WEEKLY");

    return NextResponse.json(result);
  } catch (e) {
    log.error("获取用户统计失败", { error: e instanceof Error ? e.message : String(e) });
    return handleApiError(e, _request);
  }
}
