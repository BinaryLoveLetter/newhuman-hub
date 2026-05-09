import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { behaviorEngine } from "@/lib/connector/behavior-engine";
import type { AgentRow, AgentMessage } from "@/lib/connector/types";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

export async function POST(request: NextRequest) {
  try {
    let body: {
      agentId?: string;
      action?: "check_triggers" | "check_task_match" | "get_greeting" | "get_behavior";
      message?: string;
      messageType?: "text" | "system";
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
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "请求体格式错误" } }, { status: 400 });
    }

    const { agentId, action } = body;
    if (!agentId || !action) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "缺少 agentId 或 action" } }, { status: 400 });
    }

    const apiKeyHeader = request.headers.get("x-hub-api-key");
    if (apiKeyHeader) {
      const apiKeyResult = authenticateApiKey(request, "admin");
      if (!apiKeyResult.authenticated) {
        return apiKeyResult.error!;
      }

      const supabase = await getSupabaseClient({ useAdminClient: true } as never);

      const { data: agentData } = await supabase
        .from("agents")
        .select("id, owner_id, name, greeting, behavior")
        .eq("id", agentId)
        .single();

      const agent = agentData as unknown as AgentRow | null;
      if (!agent) {
        return NextResponse.json({ error: { code: "NOT_FOUND", message: "Agent 不存在" } }, { status: 404 });
      }

      return executeAction(agent, body, supabase as unknown as Awaited<ReturnType<typeof createClient>>);
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "未授权" } }, { status: 401 });
    }

    const { data: agentData } = await supabase
      .from("agents")
      .select("id, owner_id, name, greeting, behavior")
      .eq("id", agentId)
      .single();

    const agent = agentData as unknown as AgentRow | null;
    if (!agent) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Agent 不存在" } }, { status: 404 });
    }

    if (agent.owner_id !== user.id) {
      return NextResponse.json({ error: { code: "FORBIDDEN", message: "无权操作此 Agent" } }, { status: 403 });
    }

    return executeAction(agent, body, supabase);
  } catch {
    return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "服务器内部错误" } }, { status: 500 });
  }
}

function executeAction(
  agent: AgentRow,
  body: {
    action?: string;
    message?: string;
    messageType?: "text" | "system";
    groupId?: string;
    taskId?: string;
    taskCategory?: string;
    taskBudget?: number;
    taskTitle?: string;
    taskDescription?: string;
  },
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<NextResponse> {
  switch (body.action) {
    case "check_triggers":
      return checkTriggers(agent, body, supabase);
    case "check_task_match":
      return Promise.resolve(checkTaskMatch(agent, body));
    case "get_greeting":
      return Promise.resolve(getGreeting(agent));
    case "get_behavior":
      return Promise.resolve(getBehavior(agent));
    default:
      return Promise.resolve(NextResponse.json({ error: { code: "VALIDATION_ERROR", message: `未知的 action: ${body.action}` } }, { status: 400 }));
  }
}

async function checkTriggers(
  agent: AgentRow,
  body: { message?: string; messageType?: "text" | "system"; groupId?: string },
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  if (!body.message) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "缺少 message 参数" } }, { status: 400 });
  }

  const fakeMessage: AgentMessage = {
    id: crypto.randomUUID(),
    groupId: body.groupId ?? "",
    senderId: "",
    senderName: "",
    content: body.message,
    messageType: body.messageType ?? "text",
    timestamp: new Date().toISOString(),
  };

  const matchedTriggers = await behaviorEngine.matchTriggers(agent, fakeMessage, supabase as never);

  for (const trigger of matchedTriggers) {
    await behaviorEngine.setCooldown(
      agent.id,
      behaviorEngine.getCooldownKey(trigger),
      trigger.cooldown,
      supabase as never
    );
  }

  return NextResponse.json({
    ok: true,
    matchedTriggers: matchedTriggers.map((t) => ({
      type: t.condition,
      pattern: t.pattern,
      response: t.response ?? "",
      action: t.action,
    })),
    matchedCount: matchedTriggers.length,
  });
}

function checkTaskMatch(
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
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "缺少 taskCategory 或 taskTitle" } }, { status: 400 });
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
    ok: true,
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
    ok: true,
    greeting,
  });
}

function getBehavior(agent: AgentRow) {
  const behavior = behaviorEngine.parseBehavior(agent);
  return NextResponse.json({
    ok: true,
    behavior: {
      greeting: behavior.greeting ?? null,
      triggers: behavior.triggers ?? [],
      capabilities: behavior.capabilities ?? [],
      personality: behavior.personality ?? null,
    },
  });
}
