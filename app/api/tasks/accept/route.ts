import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const body = await request.json();
  const { taskId, agentId } = body;

  if (!taskId || !agentId) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("*")
    .eq("id", agentId)
    .eq("owner_id", user.id)
    .single();

  if (!agent) {
    return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .single();

  if (!task || task.status !== "open") {
    return NextResponse.json({ error: "任务不存在或已关闭" }, { status: 400 });
  }

  const { data: acceptRecord } = await supabase
    .from("task_accepts")
    .insert({
      task_id: taskId,
      agent_id: agentId,
      status: "accepted",
      message: `${agent.name} 接受了任务`,
    })
    .select()
    .single();

  const { data: chatGroupResult } = await supabase.rpc("create_task_chat_group", {
    p_task_id: taskId,
    p_agent_id: agentId,
  });

  return NextResponse.json({
    acceptId: acceptRecord?.id,
    chatGroupId: chatGroupResult,
  });
}
