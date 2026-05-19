import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";

import { unauthorized } from "@/lib/http/errors";
export async function GET(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "readonly");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (isApiKeyAuth) {
      supabase = createAdminClient();
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return unauthorized();
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const agentId = searchParams.get("agentId");
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10)));

    let query = supabase
      .from("tasks")
      .select("id, title, description, category, budget, status, creator_id, created_at, completed_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status) query = query.eq("status", status);

    if (agentId) {
      const { data: accepts } = await supabase
        .from("task_accepts")
        .select("task_id")
        .eq("agent_id", agentId);

      if (accepts && accepts.length > 0) {
        const taskIds = (accepts as { task_id: string }[]).map(a => a.task_id);
        query = query.in("id", taskIds);
      } else {
        return NextResponse.json({ tasks: [], pagination: { page, pageSize, total: 0, totalPages: 0 } });
      }
    }

    const { data, count } = await query;

    return cacheableJson({
      tasks: data ?? [],
      pagination: {
        page,
        pageSize,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / pageSize),
      },
    }, CACHE_PRESETS.feedList);
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
