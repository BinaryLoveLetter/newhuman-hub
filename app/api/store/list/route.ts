// ============================================================
// Agent Store 列表 API —— 获取已上架 Agent 列表
// GET: 公开接口，支持分类筛选和搜索
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";
import { maskKey } from "@/lib/crypto/encrypt";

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
  const supabase = await createClient();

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

    if (error) {
      return NextResponse.json({ error: "查询失败" }, { status: 500 });
    }

    return cacheableJson({ agents: (data ?? []).map(sanitizeStoreAgent), total: data?.length || 0 }, CACHE_PRESETS.storeList);
  } catch {
    return NextResponse.json(
      { error: "查询失败" },
      { status: 500 }
    );
  }
}
