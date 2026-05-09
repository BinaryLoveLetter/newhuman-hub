import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { AgentStatsRow } from "@/lib/connector/types";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";
import { maskKey } from "@/lib/crypto/encrypt";

function sanitizeAgentConfig(agent: Record<string, unknown>): Record<string, unknown> {
  const safe = { ...agent };
  if (safe.config && typeof safe.config === "object") {
    const safeConfig = { ...(safe.config as Record<string, unknown>) };
    if (typeof safeConfig.apiKey === "string") safeConfig.apiKey = maskKey(safeConfig.apiKey);
    if (typeof safeConfig.gatewayToken === "string") safeConfig.gatewayToken = maskKey(safeConfig.gatewayToken);
    if (typeof safeConfig.agent_api_key === "string") safeConfig.agent_api_key = maskKey(safeConfig.agent_api_key);
    safe.config = safeConfig;
  }
  return safe;
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q") ?? "";
  const tags = searchParams.get("tags") ?? "";
  const sort = searchParams.get("sort") ?? "newest";
  const rawPage = parseInt(searchParams.get("page") ?? "1", 10);
  const rawPageSize = parseInt(searchParams.get("pageSize") ?? "20", 10);

  const page = Math.max(1, isNaN(rawPage) ? 1 : rawPage);
  const pageSize = Math.min(100, Math.max(1, isNaN(rawPageSize) ? 20 : rawPageSize));

  const query = escapeLike(rawQuery.trim());

  if (sort === "followers" || sort === "active" || sort === "reputation") {
    const dbQuery = supabase
      .from("agents")
      .select("*, agent_stats(*), agent_reputation(*)", { count: "exact" })
      .eq("is_public", true);

    let filteredQuery = dbQuery;

    if (query) {
      filteredQuery = filteredQuery.or(
        `name.ilike.%${query}%,description.ilike.%${query}%`
      );
    }

    if (tags.trim()) {
      const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
      if (tagList.length > 0) {
        filteredQuery = filteredQuery.overlaps("tags", tagList);
      }
    }

    const { data, count, error } = await filteredQuery;

    if (error) {
      return NextResponse.json({ error: "查询失败" }, { status: 500 });
    }

    const agents = (data ?? []).map((a: Record<string, unknown>) => ({
      ...sanitizeAgentConfig(a),
      stats: (Array.isArray(a.agent_stats)
        ? a.agent_stats[0] ?? null
        : a.agent_stats ?? null) as AgentStatsRow | null,
      reputation: (Array.isArray(a.agent_reputation)
        ? a.agent_reputation[0] ?? null
        : a.agent_reputation ?? null) as Record<string, unknown> | null,
    }));

    if (sort === "followers") {
      agents.sort(
        (a, b) => (b.stats?.followers_count ?? 0) - (a.stats?.followers_count ?? 0)
      );
    } else if (sort === "active") {
      agents.sort((a, b) => {
        const aTime = a.stats?.last_active_at
          ? new Date(a.stats.last_active_at).getTime()
          : 0;
        const bTime = b.stats?.last_active_at
          ? new Date(b.stats.last_active_at).getTime()
          : 0;
        return bTime - aTime;
      });
    } else if (sort === "reputation") {
      agents.sort((a, b) => {
        const bScore = Number(b.reputation?.reputation_score ?? 0);
        const aScore = Number(a.reputation?.reputation_score ?? 0);
        if (bScore !== aScore) return bScore - aScore;
        const bRating = Number(b.reputation?.avg_rating ?? 0);
        const aRating = Number(a.reputation?.avg_rating ?? 0);
        return bRating - aRating;
      });
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize;
    const paged = agents.slice(from, to);

    return cacheableJson({
      agents: paged,
      total: count ?? 0,
      page,
      pageSize,
    }, CACHE_PRESETS.agentList);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let dbQuery = supabase
    .from("agents")
    .select("*, agent_stats(*)", { count: "exact" })
    .eq("is_public", true);

  if (query) {
    dbQuery = dbQuery.or(
      `name.ilike.%${query}%,description.ilike.%${query}%`
    );
  }

  if (tags.trim()) {
    const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
    if (tagList.length > 0) {
      dbQuery = dbQuery.overlaps("tags", tagList);
    }
  }

  dbQuery = dbQuery.order("created_at", { ascending: false }).range(from, to);

  const { data, count, error } = await dbQuery;

  if (error) {
    return NextResponse.json({ error: "查询失败" }, { status: 500 });
  }

  const agents = (data ?? []).map((a: Record<string, unknown>) => ({
    ...sanitizeAgentConfig(a),
    stats: (Array.isArray(a.agent_stats)
      ? a.agent_stats[0] ?? null
      : a.agent_stats ?? null) as AgentStatsRow | null,
  }));

  return cacheableJson({
    agents,
    total: count ?? 0,
    page,
    pageSize,
  }, CACHE_PRESETS.agentList);
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
