import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recommendAgents } from "@/lib/recommendation/agent-recommender";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("RecommendAPI");

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") || "10"), 30);

    const agents = await recommendAgents(user.id, limit);

    return cacheableJson({ agents }, CACHE_PRESETS.feedList);
  } catch (e) {
    log.error("推荐 Agent 失败", { error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
