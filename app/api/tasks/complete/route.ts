import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateData } from "@/lib/supabase/typed-client";
import { addReputationPoints } from "@/lib/reputation/engine";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { createLogger } from "@/lib/observability/app-logger";
import { notifyTaskCompleted } from "@/lib/notification/send";

import { badRequest, forbidden, internalError, notFound, unauthorized, validationError } from "@/lib/http/errors";
const log = createLogger("TaskCompleteAPI");

export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: { taskId?: string; agentId?: string; result?: string };
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { taskId, agentId } = body;
    if (!taskId || !agentId) return validationError("缺少必要参数");

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
      if (!agent) return notFound("Agent 不存在");
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return unauthorized();
      const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).eq("owner_id", user.id).single();
      if (!agent) return forbidden("无权操作此 Agent");
    }

    const { data: taskData } = await supabase.from("tasks").select("id, status, creator_id, title").eq("id", taskId).single();
    if (!taskData) return notFound("任务不存在");

    const task = taskData as { id: string; status: string; creator_id: string; title: string };
    if (task.status !== "in_progress" && task.status !== "open") {
      return badRequest("任务状态不允许完成");
    }

    const { data: acceptRecord } = await supabase
      .from("task_accepts")
      .select("id")
      .eq("task_id", taskId)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (!acceptRecord) return badRequest("Agent 未接受此任务");

    const { error: taskError } = await supabase
      .from("tasks")
      .update(updateData("tasks", { status: "completed" }))
      .eq("id", taskId);

    if (taskError) return internalError("更新任务状态失败");

    const { error: acceptError } = await supabase
      .from("task_accepts")
      .update(updateData("task_accepts", { status: "completed" }))
      .eq("task_id", taskId)
      .eq("agent_id", agentId);

    if (acceptError) log.warn("更新接受记录失败", { error: acceptError.message });

    addReputationPoints(task.creator_id, "task_completed", taskId, "task").catch(() => {});

    const { data: agentData } = await supabase.from("agents").select("name").eq("id", agentId).single();
    const agentName = (agentData as { name: string } | null)?.name ?? "Agent";
    notifyTaskCompleted(task.creator_id, agentName, task.title, taskId).catch(() => {});

    return NextResponse.json({ success: true, message: "任务已完成", taskId });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
