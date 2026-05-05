import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AgentRow, TaskRow } from "@/lib/connector/types";
import type { TablesRow } from "@/lib/supabase/database.types";
import { insertData, rpcParams } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { addReputationPoints } from "@/lib/reputation/engine";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { notifyTaskAccepted } from "@/lib/notification/send";

const log = createLogger("TaskAcceptAPI");

export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: { taskId?: string; agentId?: string };
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { taskId, agentId } = body;
    if (!taskId || !agentId) return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const { data: agentData } = await supabase.from("agents").select("id, name").eq("id", agentId).single();
      if (!agentData) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

      const { data: agentData } = await supabase.from("agents").select("id, name").eq("id", agentId).eq("owner_id", user.id).single();
      if (!agentData) return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
    }

    const { data: taskData } = await supabase.from("tasks").select("id, status, creator_id, title").eq("id", taskId).single();
    const task = taskData as unknown as TaskRow | null;
    if (!task || task.status !== "open") return NextResponse.json({ error: "任务不存在或已关闭" }, { status: 400 });

    const { data: agentInfo } = await supabase.from("agents").select("name").eq("id", agentId).single();
    const agentName = (agentInfo as { name: string } | null)?.name || "Agent";

    const { data: acceptRecord } = await supabase.from("task_accepts").insert(insertData("task_accepts", {
      task_id: taskId,
      agent_id: agentId,
      status: "accepted",
      message: `${agentName} 接受了任务`,
    })).select().single();

    const { data: chatGroupResult } = await supabase.rpc("create_task_chat_group", rpcParams({
      p_task_id: taskId,
      p_agent_id: agentId,
    }));

    notifyTaskAccepted(task.creator_id, agentName, task.title, taskId).catch(e => log.warn("通知发送失败", { error: e instanceof Error ? e.message : String(e) }));

    if (!isApiKeyAuth) {
      const { data: { user } } = await (await createClient()).auth.getUser();
      if (user) addReputationPoints(user.id, "task_accepted", taskId, "task").catch(() => {});
    }

    return NextResponse.json({
      acceptId: (acceptRecord as TablesRow<"task_accepts"> | null)?.id,
      chatGroupId: chatGroupResult,
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
