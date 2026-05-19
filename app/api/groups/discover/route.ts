import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";

import { internalError, unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const q = searchParams.get("q");
    const sort = searchParams.get("sort") || "popular";
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = (page - 1) * limit;

    let query = supabase
      .from("groups")
      .select("*, member_count:group_members(count), tags:group_tags(tag), agents:session_agents(count)")
      .eq("is_public", true)
      .eq("group_type", "group");

    if (category) query = query.eq("category", category);
    if (q) query = query.or(`name.ilike.%${escapeLike(q)}%,description.ilike.%${escapeLike(q)}%`);

    if (sort === "newest") {
      query = query.order("created_at", { ascending: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    query = query.range(offset, offset + limit - 1);

    const { data: groups, error } = await query;
    if (error) return internalError("获取群组失败");

    const myMemberGroups = new Set<string>();
    if (user) {
      const { data: memberships } = await supabase
        .from("group_members")
        .select("group_id")
        .eq("user_id", user.id);
      for (const m of (memberships ?? []) as { group_id: string }[]) {
        myMemberGroups.add(m.group_id);
      }
    }

    const enriched = (groups ?? []).map((g: Record<string, unknown>) => ({
      ...g,
      joined: myMemberGroups.has(g.id as string),
    }));

    return cacheableJson({ groups: enriched, page, hasMore: (groups ?? []).length === limit }, CACHE_PRESETS.groupList);
  } catch (err) {
    return handleApiError(err, request);
  }
}
