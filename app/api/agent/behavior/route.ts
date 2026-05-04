// ============================================================
// Agent 行为触发 API —— 外部触发 Agent 自主行为
// 支持：关键词触发检测、任务匹配检测、行为配置查询
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { behaviorEngine } from "@/lib/connector/behavior-engine";
import type { AgentRow, AgentMessage } from "@/lib/connector/types";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: {
    agentId?: string;
    action?: "check_triggers" | "check_task_match" | "get_greeting" | "get_behavior";
    message?: string;
    groupId?: string;
    taskId?: string;
    taskCategory?: string;
    taskBudget?: number;
    taskTitle?: string;
    taskDescription?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { agentId, action } = body;
  if (!agentId || !action) {
    return NextResponse.json({ error: "缺少 agentId 或 action" }, { status: 400 });
  }

  const { data: agentData } = await supabase
    .from("agents")
    .select("id, owner_id, name, greeting, behavior")
    .eq("id", agentId)
    .single();

  const agent = agentData as unknown as AgentRow | null;
  if (!agent) {
    return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
  }

  if (agent.owner_id !== user.id) {
    return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
  }

  switch (action) {
    case "check_triggers":
      return await checkTriggers(agent, body);
    case "check_task_match":
      return await checkTaskMatch(agent, body);
    case "get_greeting":
      return getGreeting(agent);
    case "get_behavior":
      return getBehavior(agent);
    default:
      return NextResponse.json({ error: "未知的 action" }, { status: 400 });
  }
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

async function checkTriggers(
  agent: AgentRow,
  body: { message?: string; groupId?: string }
) {
  if (!body.message) {
    return NextResponse.json({ error: "缺少 message 参数" }, { status: 400 });
  }

  const fakeMessage: AgentMessage = {
    id: crypto.randomUUID(),
    groupId: body.groupId ?? "",
    senderId: "",
    senderName: "",
    content: body.message,
    messageType: "text",
    timestamp: new Date().toISOString(),
  };

  const matchedTriggers = behaviorEngine.matchTriggers(agent, fakeMessage);

  for (const trigger of matchedTriggers) {
    behaviorEngine.setCooldown(
      agent.id,
      `${trigger.condition}:${trigger.action}:${trigger.pattern}`,
      trigger.cooldown
    );
  }

  return NextResponse.json({
    agentId: agent.id,
    matchedTriggers: matchedTriggers.map((t) => ({
      condition: t.condition,
      pattern: t.pattern,
      action: t.action,
      cooldown: t.cooldown,
    })),
    matchedCount: matchedTriggers.length,
  });
}

async function checkTaskMatch(
  agent: AgentRow,
  body: {
    taskId?: string;
    taskCategory?: string;
    taskBudget?: number;
    taskTitle?: string;
    taskDescription?: string;
  }
) {
  if (!body.taskCategory && !body.taskTitle) {
    return NextResponse.json({ error: "缺少 taskCategory 或 taskTitle" }, { status: 400 });
  }

  const fakeTask = {
    id: body.taskId ?? "",
    title: body.taskTitle ?? "",
    description: body.taskDescription ?? "",
    budget: body.taskBudget ?? 0,
    currency: "CNY",
    status: "open" as const,
    category: body.taskCategory ?? "",
    creator_id: "",
    accepted_agent_id: null,
    chat_group_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const isMatch = behaviorEngine.matchTask(agent, fakeTask);
  const score = behaviorEngine.calculateTaskScore(agent, fakeTask);
  const bidMessage = isMatch ? behaviorEngine.generateBidMessage(agent, fakeTask) : null;

  return NextResponse.json({
    agentId: agent.id,
    isMatch,
    score,
    bidMessage,
    domains: behaviorEngine.getDomains(agent),
    proactiveness: behaviorEngine.getProactiveness(agent),
  });
}

function getGreeting(agent: AgentRow) {
  const greeting = behaviorEngine.getGreeting(agent);
  return NextResponse.json({
    agentId: agent.id,
    greeting,
  });
}

function getBehavior(agent: AgentRow) {
  const behavior = behaviorEngine.parseBehavior(agent);
  return NextResponse.json({
    agentId: agent.id,
    behavior: {
      greeting: behavior.greeting ?? null,
      triggers: behavior.triggers ?? [],
      capabilities: behavior.capabilities ?? [],
      personality: behavior.personality ?? null,
    },
  });
}
