import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { createLogger } from "@/lib/observability/app-logger";
import { AUTO_APPROVE_THRESHOLD } from "@/lib/review";

import { badRequest, conflict, forbidden, internalError, notFound, unauthorized, validationError } from "@/lib/http/errors";
const log = createLogger("StoreSubmitAPI");

export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: { agentId?: string; description?: string };
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { agentId } = body;
    if (!agentId) return badRequest("缺少 agentId");

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
      if (!agent) return notFound("Agent 不存在");
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return unauthorized();

      const rl = await enforceRateLimit(request, "store", user.id);
      if (rl) return rl;

      const { data: agent, error: agentError } = await supabase
        .from("agents")
        .select("id")
        .eq("id", agentId)
        .eq("owner_id", user.id)
        .single();

      if (agentError || !agent) {
        return forbidden("Agent 不存在或不属于当前用户");
      }
    }

    const { data: quota } = await supabase
      .from("agent_quotas")
      .select("review_status")
      .eq("agent_id", agentId)
      .single();

    if (!quota) return notFound("Agent 配额记录不存在");

    const currentStatus = (quota as Record<string, unknown>).review_status as string;
    if (currentStatus === "pending") return conflict("Agent 已在审核中");
    if (currentStatus === "approved") return conflict("Agent 已通过审核");

    const { error: updateError } = await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", { review_status: "pending" }))
      .eq("agent_id", agentId);

    if (updateError) return internalError("提交审核失败");

    // 异步触发自动审查，不阻塞提交响应
    import("@/lib/review").then(({ agentReviewEngine }) => {
      agentReviewEngine.review(agentId, { saveToDb: true })
        .then(async (report) => {
          log.info("自动审查完成", { agentId, score: report.overallScore, passed: report.passed });
          if (report.passed && report.overallScore >= AUTO_APPROVE_THRESHOLD) {
            const adminClient = createAdminClient();
            const { error: approveError } = await adminClient
              .from("agent_quotas")
              .update(updateData("agent_quotas", { review_status: "approved", is_listed: true }))
              .eq("agent_id", agentId);
            if (approveError) {
              log.error("自动批准失败", { agentId, error: approveError.message });
            } else {
              log.info("Agent 自动审查高分通过，已自动批准上架", { agentId, score: report.overallScore });
            }
          }
        })
        .catch((err) => {
          log.error("自动审查失败", { error: err instanceof Error ? err.message : String(err), agentId });
        });
    });

    return NextResponse.json({ success: true, message: "Agent 已提交上架审核", agentId });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
