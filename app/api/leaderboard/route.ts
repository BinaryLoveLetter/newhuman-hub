import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getLatestReviewMap } from "@/lib/review";
import type { AgentReviewRow } from "@/lib/connector/types";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";

type Dimension = "overall" | "code_quality" | "functionality" | "security" | "community";

export async function GET(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "readonly");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  if (isApiKeyAuth) {
    supabase = createAdminClient();
  } else {
    supabase = await createClient();
  }

  const { searchParams } = new URL(request.url);
  const dimension = (searchParams.get("dimension") || "overall") as Dimension;
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 100);

  try {
    const { data: reviewRows } = await supabase
      .from("agent_reviews")
      .select("agent_id, overall_score, code_quality_score, functionality_score, security_score, community_score, passed, created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (!reviewRows || reviewRows.length === 0) {
      return cacheableJson({ agents: [], total: 0 }, CACHE_PRESETS.storeList);
    }

    const latestMap = getLatestReviewMap(reviewRows as unknown as AgentReviewRow[]);
    const agentIds = Object.keys(latestMap);

    const { data: agentData } = await supabase
      .from("agents")
      .select("id, name, description, agent_type, owner_id")
      .in("id", agentIds)
      .eq("is_public", true);

    if (!agentData) {
      return cacheableJson({ agents: [], total: 0 }, CACHE_PRESETS.storeList);
    }

    const typedReviews = reviewRows as unknown as AgentReviewRow[];
    const agents = (agentData as unknown as Record<string, unknown>[])
      .filter((a) => latestMap[a.id as string])
      .map((a) => {
        const agentId = a.id as string;
        const review = latestMap[agentId];
        const fullReview = typedReviews.find(r => r.agent_id === agentId);
        let sortScore: number;
        switch (dimension) {
          case "code_quality": sortScore = fullReview?.code_quality_score ?? 0; break;
          case "functionality": sortScore = fullReview?.functionality_score ?? 0; break;
          case "security": sortScore = fullReview?.security_score ?? 0; break;
          case "community": sortScore = fullReview?.community_score ?? 0; break;
          default: sortScore = review.score;
        }
        return {
          id: a.id,
          name: a.name,
          description: a.description,
          agent_type: a.agent_type,
          review_score: review.score,
          review_passed: review.passed,
          dimension_score: sortScore,
        };
      })
      .sort((a, b) => b.dimension_score - a.dimension_score)
      .slice(0, limit);

    return cacheableJson({ agents, total: agents.length }, CACHE_PRESETS.storeList);
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
