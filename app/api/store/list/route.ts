import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";
import { maskKey } from "@/lib/crypto/encrypt";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getLatestReviewMap } from "@/lib/review";
import type { AgentReviewRow } from "@/lib/connector/types";

import { internalError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
function sanitizeStoreAgent(item: Record<string, unknown>): Record<string, unknown> {
  const safe = { ...item };
  const agent = safe.agents as Record<string, unknown> | undefined;
  if (agent && typeof agent === "object") {
    const safeAgent = { ...agent };
    if (safeAgent.config && typeof safeAgent.config === "object") {
      const safeConfig = { ...(safeAgent.config as Record<string, unknown>) };
      if (typeof safeConfig.apiKey === "string") safeConfig.apiKey = maskKey(safeConfig.apiKey);
      if (typeof safeConfig.gatewayToken === "string") safeConfig.gatewayToken = maskKey(safeConfig.gatewayToken);
      if (typeof safeConfig.agent_api_key === "string") safeConfig.agent_api_key = maskKey(safeConfig.agent_api_key);
      safeAgent.config = safeConfig;
    }
    safe.agents = safeAgent;
  }
  return safe;
}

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
  const category = searchParams.get("category");
  const search = searchParams.get("search");
  const sort = searchParams.get("sort") || "newest";

  try {
    let query = supabase
      .from("agent_quotas")
      .select("*, agents(*)")
      .eq("is_listed", true)
      .eq("review_status", "approved");

    if (category) {
      query = query.contains("agents.category", [category]);
    }

    if (search) {
      query = query.or(`agents.name.ilike.%${escapeLike(search)}%,agents.description.ilike.%${escapeLike(search)}%`);
    }

    switch (sort) {
      case "rating":
        query = query.order("daily_token_limit", { ascending: false });
        break;
      case "popular":
        query = query.order("daily_request_used", { ascending: false });
        break;
      case "newest":
      default:
        query = query.order("reset_at", { ascending: false });
        break;
    }

    const { data, error } = await query.limit(50);

    if (error) return internalError("查询失败");

    const items = (data ?? []) as Record<string, unknown>[];

    // 附加审查评分
    if (items.length > 0) {
      const agentIds = items.map((i) => i.agent_id as string);
      const { data: reviewRows } = await supabase
        .from("agent_reviews")
        .select("agent_id, overall_score, passed")
        .in("agent_id", agentIds)
        .order("created_at", { ascending: false });

      if (reviewRows) {
        const scoreMap = getLatestReviewMap(reviewRows as unknown as AgentReviewRow[]);
        for (const item of items) {
          const score = scoreMap[item.agent_id as string];
          if (score) {
            item.review_score = score.score;
            item.review_passed = score.passed;
          }
        }
      }
    }

    return cacheableJson(
      { agents: items.map(sanitizeStoreAgent), total: items.length },
      CACHE_PRESETS.storeList
    );
  } catch (err) {
    return handleApiError(err, request, undefined, "查询失败");
  }
}
