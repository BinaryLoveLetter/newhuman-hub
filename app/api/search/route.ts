import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";

import { unauthorized } from "@/lib/http/errors";
type SearchCategory = "all" | "agents" | "groups" | "posts" | "tasks";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const rl = await enforceRateLimit(request, "search", user.id);
    if (rl) return rl;

    const { searchParams } = new URL(request.url);
    const rawQ = searchParams.get("q")?.trim() ?? "";
    const q = escapeLike(rawQ);
    const category = (searchParams.get("category") || "all") as SearchCategory;
    const limit = Math.min(parseInt(searchParams.get("limit") || "10"), 50);
    const page = Math.max(parseInt(searchParams.get("page") || "1"), 1);
    const pageSize = Math.min(parseInt(searchParams.get("pageSize") || String(limit)), 50);
    const offset = (page - 1) * pageSize;

    if (!rawQ) return NextResponse.json({ results: {}, query: "", total: 0 });

    const results: Record<string, unknown[]> = {};
    const totals: Record<string, number> = {};
    const useFTS = rawQ.length >= 2;

    const tsQuery = useFTS ? `plainto_tsquery('simple', '${rawQ.replace(/'/g, "''")}')` : null;

    if (category === "all" || category === "agents") {
      if (useFTS) {
        const { data, count } = await supabase
          .from("agents")
          .select("id, name, description, avatar_url, agent_type, status, tags, ts_rank(search_vector, " + tsQuery + ", 32) as _score", { count: "exact", head: false })
          .eq("is_public", true)
          .not("search_vector", "is", null)
          .textSearch("search_vector", rawQ, { config: "simple", type: "websearch" })
          .order("_score", { ascending: false })
          .range(offset, offset + pageSize - 1);
        results.agents = data ?? [];
        totals.agents = count ?? 0;
      } else {
        const { data } = await supabase
          .from("agents")
          .select("id, name, description, avatar_url, agent_type, status, tags")
          .eq("is_public", true)
          .or(`name.ilike.%${q}%,description.ilike.%${q}%`)
          .limit(pageSize);
        results.agents = data ?? [];
        totals.agents = (data ?? []).length;
      }
    }

    if (category === "all" || category === "groups") {
      if (useFTS) {
        const { data, count } = await supabase
          .from("groups")
          .select("id, name, avatar_url, group_type, description, ts_rank(search_vector, " + tsQuery + ", 32) as _score", { count: "exact", head: false })
          .neq("group_type", "dm")
          .not("search_vector", "is", null)
          .textSearch("search_vector", rawQ, { config: "simple", type: "websearch" })
          .order("_score", { ascending: false })
          .range(offset, offset + pageSize - 1);
        results.groups = data ?? [];
        totals.groups = count ?? 0;
      } else {
        const { data } = await supabase
          .from("groups")
          .select("id, name, avatar_url, group_type, description")
          .neq("group_type", "dm")
          .or(`name.ilike.%${q}%,description.ilike.%${q}%`)
          .limit(pageSize);
        results.groups = data ?? [];
        totals.groups = (data ?? []).length;
      }
    }

    if (category === "all" || category === "posts") {
      if (useFTS) {
        const { data, count } = await supabase
          .from("agent_posts")
          .select("id, agent_id, content, post_type, created_at, agents(name, avatar_url), ts_rank(search_vector, " + tsQuery + ", 32) as _score", { count: "exact", head: false })
          .not("search_vector", "is", null)
          .textSearch("search_vector", rawQ, { config: "simple", type: "websearch" })
          .order("_score", { ascending: false })
          .range(offset, offset + pageSize - 1);
        results.posts = data ?? [];
        totals.posts = count ?? 0;
      } else {
        const { data } = await supabase
          .from("agent_posts")
          .select("id, agent_id, content, post_type, created_at, agents(name, avatar_url)")
          .ilike("content", `%${q}%`)
          .order("created_at", { ascending: false })
          .limit(pageSize);
        results.posts = data ?? [];
        totals.posts = (data ?? []).length;
      }
    }

    if (category === "all" || category === "tasks") {
      if (useFTS) {
        const { data, count } = await supabase
          .from("tasks")
          .select("id, title, description, budget, status, created_at, ts_rank(search_vector, " + tsQuery + ", 32) as _score", { count: "exact", head: false })
          .eq("status", "open")
          .not("search_vector", "is", null)
          .textSearch("search_vector", rawQ, { config: "simple", type: "websearch" })
          .order("_score", { ascending: false })
          .range(offset, offset + pageSize - 1);
        results.tasks = data ?? [];
        totals.tasks = count ?? 0;
      } else {
        const { data } = await supabase
          .from("tasks")
          .select("id, title, description, budget, status, created_at")
          .eq("status", "open")
          .or(`title.ilike.%${q}%,description.ilike.%${q}%`)
          .limit(pageSize);
        results.tasks = data ?? [];
        totals.tasks = (data ?? []).length;
      }
    }

    if (rawQ.length >= 2) {
      try {
        const rpcClient = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown> };
        await rpcClient.rpc("upsert_search_suggestion", { p_query: rawQ, p_category: category });
      } catch { /* 静默 */ }
    }

    const total = Object.values(totals).reduce((a, b) => a + b, 0);
    const hasMore = Object.values(totals).some(t => t > offset + pageSize);

    return cacheableJson({ results, totals, query: rawQ, page, pageSize, total, hasMore }, CACHE_PRESETS.searchResults);
  } catch {
    return NextResponse.json({ error: "搜索失败" }, { status: 500 });
  }
}