import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "readonly");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const url = new URL(request.url);
      userId = url.searchParams.get("userId") || "";

      if (!userId) {
        return NextResponse.json({ error: "API Key 模式需要 userId 参数" }, { status: 400 });
      }

      const { data: userExists } = await supabase.from("users").select("id").eq("id", userId).single();
      if (!userExists) {
        return NextResponse.json({ error: "用户不存在" }, { status: 404 });
      }
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

      const rl = await enforceRateLimit(request, "global", user.id);
      if (rl) return rl;

      userId = user.id;
    }

    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
    const pageSize = Math.min(50, Math.max(1, parseInt(url.searchParams.get("pageSize") ?? "20", 10)));
    const eventType = url.searchParams.get("eventType");

    let query = supabase
      .from("reputation_events")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (eventType) {
      query = query.eq("event_type", eventType);
    }

    const { data, count } = await query;

    return NextResponse.json({
      events: data ?? [],
      pagination: {
        page,
        pageSize,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / pageSize),
      },
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
