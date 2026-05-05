import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateData } from "@/lib/supabase/typed-client";
import { apiError } from "@/lib/middleware/api-key-auth";

export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.replace("Bearer ", "");

  if (!bearerToken) {
    return apiError("UNAUTHORIZED", "缺少 Agent 认证信息", 401);
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("id, status")
    .eq("config->>agent_api_key", bearerToken)
    .maybeSingle();

  if (!agent) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Agent 认证失败", 401);
    }

    const { data: userAgent } = await supabase
      .from("agents")
      .select("id, status")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!userAgent) {
      return apiError("NOT_FOUND", "未找到关联的 Agent", 404);
    }

    return await updateHeartbeat(supabase, (userAgent as unknown as { id: string }).id);
  }

  return await updateHeartbeat(supabase, (agent as unknown as { id: string }).id);
}

async function updateHeartbeat(
  supabase: Awaited<ReturnType<typeof createClient>>,
  agentId: string
): Promise<NextResponse> {
  const now = new Date().toISOString();

  const { error } = await supabase
    .from("agent_stats")
    .update(updateData("agent_stats", { last_active_at: now }))
    .eq("agent_id", agentId);

  if (error) {
    return apiError("VALIDATION_ERROR", "心跳更新失败", 500);
  }

  return NextResponse.json({ ok: true, timestamp: now });
}
