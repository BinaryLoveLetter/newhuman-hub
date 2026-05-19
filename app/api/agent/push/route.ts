import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertData } from "@/lib/supabase/typed-client";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

import { forbidden, internalError, notFound, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { agentId, targetUserId, pushType, content, scheduledAt } = body as {
      agentId?: string; targetUserId?: string; pushType?: string; content?: string; scheduledAt?: string;
    };
    if (!agentId || !targetUserId || !pushType || !content) {
      return validationError("缺少必要参数");
    }

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
      if (!agent) return notFound("Agent 不存在");
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return unauthorized();
      userId = user.id;

      const { data: agent } = await supabase.from("agents").select("owner_id").eq("id", agentId).single();
      if ((agent as unknown as { owner_id: string } | null)?.owner_id !== userId) {
        return forbidden("只能为自己的 Agent 创建推送");
      }
    }

    const { data: config } = await supabase
      .from("agent_push_config")
      .select("enabled, push_types")
      .eq("user_id", targetUserId)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (config) {
      const c = config as { enabled: boolean; push_types: string[] };
      if (!c.enabled) return forbidden("用户已关闭此 Agent 的推送");
      if (!c.push_types.includes(pushType)) return forbidden("用户未开启此推送类型");
    }

    const validPushType = pushType as "reminder" | "recommendation" | "daily_report" | "proactive_chat";

    const { error } = await supabase.from("agent_push_queue").insert(insertData("agent_push_queue", {
      agent_id: agentId,
      user_id: targetUserId,
      push_type: validPushType,
      content,
      scheduled_at: scheduledAt || null,
    }));

    if (error) return internalError("创建推送失败");
    return NextResponse.json({ message: "推送已创建" }, { status: 201 });
  } catch (err) {
    return handleApiError(err, request);
  }
}
