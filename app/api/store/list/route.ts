// ============================================================
// Agent Store 列表 API —— 获取已上架 Agent 列表
// GET: 公开接口，支持分类筛选和搜索
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";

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

    return cacheableJson({ agents: data, total: data?.length || 0 }, CACHE_PRESETS.storeList);
  } catch {
    return NextResponse.json(
      { error: "查询失败" },
      { status: 500 }
    );
  }
}
