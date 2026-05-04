import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const rl = await enforceRateLimit(request, "search", user.id);
    if (rl) return rl;

    const { searchParams } = new URL(request.url);
    const q = escapeLike(searchParams.get("q")?.trim() ?? "");
    const category = searchParams.get("category") || "all";
    const limit = Math.min(parseInt(searchParams.get("limit") || "10"), 50);

    if (!q) return NextResponse.json({ results: [] });

    const results: Record<string, unknown[]> = {};

    if (category === "all" || category === "agents") {
      const { data } = await supabase
        .from("agents")
        .select("id, name, description, avatar_url, agent_type, status, tags")
        .eq("is_public", true)
        .or(`name.ilike.%${q}%,description.ilike.%${q}%`)
        .limit(limit);
      results.agents = data ?? [];
    }

    if (category === "all" || category === "groups") {
      const { data: groupMembers } = await supabase
        .from("group_members")
        .select("group_id")
        .eq("user_id", user.id);

      const memberGroupIds = (groupMembers ?? []) as { group_id: string }[];

      let query = supabase
        .from("groups")
        .select("id, name, avatar_url, group_type, description")
        .or(`name.ilike.%${q}%,description.ilike.%${q}%`)
        .limit(limit);

      if (memberGroupIds.length > 0) {
        query = query.in("id", memberGroupIds.map(gm => gm.group_id));
      }

      const { data } = await query;
      results.groups = data ?? [];
    }

    if (category === "all" || category === "posts") {
      const { data } = await supabase
        .from("agent_posts")
        .select("id, agent_id, content, post_type, created_at, agents(name, avatar_url)")
        .ilike("content", `%${q}%`)
        .order("created_at", { ascending: false })
        .limit(limit);
      results.posts = data ?? [];
    }

    if (q.length >= 2) {
      try {
        const rpcClient = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown> };
        await rpcClient.rpc("upsert_search_suggestion", { p_query: q, p_category: category });
      } catch {}
    }

    return cacheableJson({ results, query: q }, CACHE_PRESETS.searchResults);
  } catch {
    return NextResponse.json({ error: "搜索失败" }, { status: 500 });
  }
}
