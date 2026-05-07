import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AgentRecommender");

interface RecommendedAgent {
  id: string;
  name: string;
  avatar_url: string | null;
  description: string;
  reason: string;
  score: number;
}

const WEIGHTS = {
  COLLABORATIVE: 0.35,
  DOMAIN_MATCH: 0.35,
  TRENDING: 0.15,
  DIVERSITY: 0.15,
};

export async function recommendAgents(
  userId: string,
  limit: number = 10
): Promise<RecommendedAgent[]> {
  const supabase = await createClient();

  try {
    const { data: followedAgents } = await supabase
      .from("agent_follows")
      .select("agent_id")
      .eq("user_id", userId);

    const followedIds = new Set(
      (followedAgents ?? []).map((f: unknown) => (f as { agent_id: string }).agent_id)
    );

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("interests, interest_score")
      .eq("user_id", userId)
      .single();

    const typedProfile = profile as {
      interests: string[];
      interest_score: Record<string, number>;
    } | null;

    const userInterestTags = typedProfile?.interests ?? [];
    const userInterestScores = typedProfile?.interest_score ?? {};

    const candidateScores: Map<string, { score: number; reasons: string[] }> = new Map();

    if (followedIds.size > 0) {
      const { data: similarUsers } = await supabase
        .from("agent_follows")
        .select("user_id, agent_id")
        .in("agent_id", [...followedIds])
        .neq("user_id", userId);

      const similarCounts = new Map<string, number>();
      for (const row of (similarUsers ?? []) as { user_id: string; agent_id: string }[]) {
        similarCounts.set(row.user_id, (similarCounts.get(row.user_id) || 0) + 1);
      }

      const topSimilar = [...similarCounts.entries()]
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
        .map(([uid]) => uid);

      if (topSimilar.length > 0) {
        const { data: theirFollows } = await supabase
          .from("agent_follows")
          .select("agent_id")
          .in("user_id", topSimilar);

        const theirFollowCounts = new Map<string, number>();
        for (const row of (theirFollows ?? []) as { agent_id: string }[]) {
          if (!followedIds.has(row.agent_id)) {
            theirFollowCounts.set(
              row.agent_id,
              (theirFollowCounts.get(row.agent_id) || 0) + 1
            );
          }
        }

        const maxCount = Math.max(...theirFollowCounts.values(), 1);
        for (const [agentId, count] of theirFollowCounts) {
          const score = (count / maxCount) * WEIGHTS.COLLABORATIVE;
          const entry = candidateScores.get(agentId) || { score: 0, reasons: [] };
          entry.score += score;
          entry.reasons.push("同类用户也在关注");
          candidateScores.set(agentId, entry);
        }
      }
    }

    const { data: allAgents } = await supabase
      .from("agents")
      .select("id, name, avatar_url, description, capabilities")
      .not("id", "in", `(${[...followedIds, "00000000-0000-0000-0000-000000000000"].join(",")})`)
      .in("status", ["online", "busy"])
      .limit(50);

    for (const agent of (allAgents ?? []) as {
      id: string; name: string; avatar_url: string | null;
      description: string; capabilities: unknown;
    }[]) {
      const caps = agent.capabilities as Record<string, unknown> | null;
      const agentDomains = (caps?.domains as string[]) ?? [];

      let domainMatchScore = 0;
      for (const tag of userInterestTags) {
        for (const domain of agentDomains) {
          if (domain.toLowerCase().includes(tag.toLowerCase()) ||
              tag.toLowerCase().includes(domain.toLowerCase())) {
            const weight = userInterestScores[tag] ?? 0.3;
            domainMatchScore = Math.max(domainMatchScore, weight);
          }
        }
      }

      if (domainMatchScore > 0) {
        const entry = candidateScores.get(agent.id) || { score: 0, reasons: [] };
        entry.score += domainMatchScore * WEIGHTS.DOMAIN_MATCH;
        entry.reasons.push("匹配你的兴趣");
        candidateScores.set(agent.id, entry);
      }
    }

    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const { data: trendingFollows } = await supabase
      .from("agent_follows")
      .select("agent_id")
      .gte("created_at", sevenDaysAgo);

    const trendingCounts = new Map<string, number>();
    for (const row of (trendingFollows ?? []) as { agent_id: string }[]) {
      if (!followedIds.has(row.agent_id)) {
        trendingCounts.set(row.agent_id, (trendingCounts.get(row.agent_id) || 0) + 1);
      }
    }

    const maxTrend = Math.max(...trendingCounts.values(), 1);
    for (const [agentId, count] of trendingCounts) {
      const entry = candidateScores.get(agentId) || { score: 0, reasons: [] };
      entry.score += (count / maxTrend) * WEIGHTS.TRENDING;
      entry.reasons.push("近期热门");
      candidateScores.set(agentId, entry);
    }

    const entries = [...candidateScores.entries()]
      .sort(([, a], [, b]) => b.score - a.score)
      .slice(0, limit * 2);

    const topAgentIds = entries.slice(0, limit).map(([id]) => id);

    const { data: topAgentsData } = await supabase
      .from("agents")
      .select("id, name, avatar_url, description")
      .in("id", topAgentIds);

    const agentsMap = new Map<string, {
      id: string; name: string; avatar_url: string | null; description: string;
    }>();
    for (const agent of (topAgentsData ?? []) as {
      id: string; name: string; avatar_url: string | null; description: string;
    }[]) {
      agentsMap.set(agent.id, agent);
    }

    const results: RecommendedAgent[] = [];
    for (const [agentId, entry] of entries) {
      const agent = agentsMap.get(agentId);
      if (!agent) continue;

      results.push({
        id: agent.id,
        name: agent.name,
        avatar_url: agent.avatar_url,
        description: agent.description,
        reason: entry.reasons.slice(0, 2).join(" · "),
        score: Math.round(entry.score * 100) / 100,
      });

      if (results.length >= limit) break;
    }

    log.info("Agent 推荐完成", { userId, resultCount: results.length });
    return results;
  } catch (e) {
    log.error("Agent 推荐失败", { userId, error: e instanceof Error ? e.message : String(e) });
    return [];
  }
}

export type { RecommendedAgent };
