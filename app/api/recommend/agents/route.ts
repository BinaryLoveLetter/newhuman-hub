import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recommendAgents } from "@/lib/recommendation/agent-recommender";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";
import { createLogger } from "@/lib/observability/app-logger";
import { getLatestReviewMap } from "@/lib/review";
import type { AgentReviewRow } from "@/lib/connector/types";

import { unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
const log = createLogger("RecommendAPI");

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") || "10"), 30);

    const agents = await recommendAgents(user.id, limit);

    // 附加审查评分
    if (agents.length > 0) {
      const agentIds = agents.map((a: { id: string }) => a.id);
      const { data: reviewRows } = await supabase
        .from("agent_reviews")
        .select("agent_id, overall_score, passed")
        .in("agent_id", agentIds)
        .order("created_at", { ascending: false });

      if (reviewRows) {
        const scoreMap = getLatestReviewMap(reviewRows as unknown as AgentReviewRow[]);
        for (const agent of agents) {
          const score = scoreMap[agent.id];
          if (score) {
            (agent as unknown as Record<string, unknown>).review_score = score.score;
          }
        }
      }
    }

    return cacheableJson({ agents }, CACHE_PRESETS.feedList);
  } catch (e) {
    log.error("推荐 Agent 失败", { error: e instanceof Error ? e.message : String(e) });
    return handleApiError(e, request);
  }
}
