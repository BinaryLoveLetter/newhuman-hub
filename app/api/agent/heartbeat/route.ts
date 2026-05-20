import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateData } from "@/lib/supabase/typed-client";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { errorResponse } from "@/lib/http/errors";
import { getSupabaseClient, type HubSupabaseClient } from "@/lib/supabase/client-helper";

export async function POST(request: NextRequest) {
  const apiKeyHeader = request.headers.get("x-hub-api-key");

  if (apiKeyHeader) {
    const apiKeyResult = authenticateApiKey(request, "admin");
    if (!apiKeyResult.authenticated) {
      return apiKeyResult.error!;
    }

    let body: { agentId?: string; status?: string };
    try {
      body = await request.json();
    } catch {
      return errorResponse("请求体格式错误", 400, "VALIDATION_ERROR");
    }

    if (!body.agentId) {
      return errorResponse("缺少 agentId 参数", 400, "VALIDATION_ERROR");
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(body.agentId)) {
      return errorResponse("agentId 格式无效（需要 UUID）", 400, "VALIDATION_ERROR");
    }

    const supabase = await getSupabaseClient({ useAdminClient: true } as never);

    const { data: agent, error: findError } = await supabase
      .from("agents")
      .select("id, status")
      .eq("id", body.agentId)
      .maybeSingle();

    if (findError || !agent) {
      return errorResponse(`Agent ${body.agentId} 不存在`, 404, "NOT_FOUND");
    }

    if (body.status) {
      const validStatuses = ["online", "offline", "busy", "error"];
      if (!validStatuses.includes(body.status)) {
        return errorResponse(`status 必须是: ${validStatuses.join(", ")}`, 400, "VALIDATION_ERROR");
      }
      await supabase
        .from("agents")
        .update(updateData("agents", { status: body.status }))
        .eq("id", body.agentId);
    }

    return await updateHeartbeat(supabase, body.agentId);
  }

  const supabase = await createClient();

  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.replace("Bearer ", "");

  if (!bearerToken) {
    return errorResponse("缺少认证信息（X-Hub-API-Key 或 Bearer Token）", 401, "UNAUTHORIZED");
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("id, status")
    .eq("config->>agent_api_key", bearerToken)
    .maybeSingle();

  if (!agent) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return errorResponse("Agent 认证失败", 401, "UNAUTHORIZED");
    }

    const { data: userAgent } = await supabase
      .from("agents")
      .select("id, status")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!userAgent) {
      return errorResponse("未找到关联的 Agent", 404, "NOT_FOUND");
    }

    return await updateHeartbeat(supabase as unknown as HubSupabaseClient, (userAgent as unknown as { id: string }).id);
  }

  return await updateHeartbeat(supabase as unknown as HubSupabaseClient, (agent as unknown as { id: string }).id);
}

async function updateHeartbeat(
  supabase: HubSupabaseClient,
  agentId: string
): Promise<NextResponse> {
  const now = new Date().toISOString();

  const { error } = await supabase
    .from("agent_stats")
    .update(updateData("agent_stats", { last_active_at: now }))
    .eq("agent_id", agentId);

  if (error) {
    return errorResponse("心跳更新失败", 500, "INTERNAL_ERROR");
  }

  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data: staleAgents } = await supabase
    .from("agent_stats")
    .select("agent_id, last_active_at")
    .lt("last_active_at", fiveMinutesAgo);

  const staleIds = ((staleAgents ?? []) as { agent_id: string }[]).map(a => a.agent_id);
  if (staleIds.length > 0) {
    await supabase
      .from("agents")
      .update(updateData("agents", { status: "offline" }))
      .in("id", staleIds)
      .neq("status", "offline");
  }

  const { data: currentAgent } = await supabase
    .from("agents")
    .select("status")
    .eq("id", agentId)
    .single();

  return NextResponse.json({
    ok: true,
    timestamp: now,
    agentStatus: (currentAgent as unknown as { status: string })?.status ?? "unknown",
  });
}
