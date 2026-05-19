import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

import { badRequest, conflict, forbidden, internalError, notFound, unauthorized, validationError } from "@/lib/http/errors";
export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string | undefined;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: { agentId?: string; groupId?: string; userId?: string };
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { agentId, groupId } = body;
    if (!agentId || !groupId) return badRequest("缺少 agentId 或 groupId");

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      userId = body.userId;
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return unauthorized();
      userId = user.id;

      const rl = await enforceRateLimit(request, "store", user.id);
      if (rl) return rl;
    }

    const { data: quota } = await supabase
      .from("agent_quotas")
      .select("is_listed, review_status")
      .eq("agent_id", agentId)
      .single();

    if (!quota) return notFound("Agent 配额记录不存在");

    const quotaData = quota as { is_listed: boolean; review_status: string };
    if (!quotaData.is_listed || quotaData.review_status !== "approved") {
      return forbidden("Agent 未通过审核，无法部署");
    }

    if (!isApiKeyAuth && userId) {
      const { data: membership } = await supabase
        .from("group_members")
        .select("role")
        .eq("group_id", groupId)
        .eq("user_id", userId)
        .single();

      if (!membership) return forbidden("您不是该群组成员");
    }

    const { error: sessionAgentError } = await supabase
      .from("session_agents")
      .insert(insertData("session_agents", {
        group_id: groupId,
        agent_id: agentId,
        added_by: userId || null,
      }));

    if (sessionAgentError) {
      if ((sessionAgentError as { code: string }).code === "23505") {
        return conflict("Agent 已在该群组中");
      }
      return internalError("部署失败");
    }

    return NextResponse.json({ success: true, message: "Agent 已成功部署到群组", agentId, groupId });
  } catch {
    return NextResponse.json({ error: "部署失败" }, { status: 500 });
  }
}
