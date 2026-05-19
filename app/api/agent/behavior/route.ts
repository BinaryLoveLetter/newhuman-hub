import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { behaviorEngine } from "@/lib/connector/behavior-engine";
import type { AgentRow, AgentMessage } from "@/lib/connector/types";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";
import { parseAndValidate } from "@/lib/validation/schemas";
import { validationError, notFound, unauthorized, forbidden } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";

const BehaviorSchema = z.object({
  agentId: z.string().uuid("agentId 必须为有效 UUID"),
  action: z.enum(["check_triggers", "check_task_match", "get_greeting", "get_behavior"]),
  message: z.string().max(10000).optional(),
  messageType: z.enum(["text", "system"]).optional(),
  groupId: z.string().uuid().optional(),
  taskId: z.string().uuid().optional(),
  taskCategory: z.string().max(100).optional(),
  taskBudget: z.number().nonnegative().optional(),
  taskTitle: z.string().max(500).optional(),
  taskDescription: z.string().max(5000).optional(),
});

type BehaviorBody = z.infer<typeof BehaviorSchema>;

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseAndValidate(request, BehaviorSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    const { agentId } = body;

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
        return notFound("Agent 不存在");
      }

      return executeAction(agent, body, supabase as unknown as Awaited<ReturnType<typeof createClient>>);
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return unauthorized();
    }

    const { data: agentData } = await supabase
      .from("agents")
      .select("id, owner_id, name, greeting, behavior")
      .eq("id", agentId)
      .single();

    const agent = agentData as unknown as AgentRow | null;
    if (!agent) {
      return notFound("Agent 不存在");
    }

    if (agent.owner_id !== user.id) {
      return forbidden("无权操作此 Agent");
    }

    return executeAction(agent, body, supabase);
  } catch (err) {
    return handleApiError(err, request);
  }
}

function executeAction(
  agent: AgentRow,
  body: BehaviorBody,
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
      return Promise.resolve(validationError(`未知的 action: ${body.action}`));
  }
}

async function checkTriggers(
  agent: AgentRow,
  body: { message?: string; messageType?: "text" | "system"; groupId?: string },
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  if (!body.message) {
    return validationError("缺少 message 参数");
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
    return validationError("缺少 taskCategory 或 taskTitle");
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
