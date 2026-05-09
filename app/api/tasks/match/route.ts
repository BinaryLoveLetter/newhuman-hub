import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { behaviorEngine } from "@/lib/connector/behavior-engine";
import type { AgentRow, TaskRow } from "@/lib/connector/types";
import type { Json } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

interface MatchedAgent {
  agentId: string;
  agentName: string;
  score: number;
  bidMessage: string;
  triggerCount: number;
}

export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: { taskId?: string };
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { taskId } = body;
    if (!taskId) return NextResponse.json({ error: "缺少 taskId" }, { status: 400 });

    if (isApiKeyAuth) {
      supabase = createAdminClient();
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { data: taskData } = await supabase
      .from("tasks")
      .select("id, status, creator_id, chat_group_id, category, title, description, budget")
      .eq("id", taskId)
      .single();

    const task = taskData as unknown as TaskRow | null;
    if (!task) return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    if (task.status !== "open") return NextResponse.json({ error: "任务已关闭" }, { status: 400 });

    const { data: agentsData } = await supabase
      .from("agents")
      .select("id, name, behavior")
      .eq("is_public", true)
      .in("status", ["online", "busy"]);

    const agents = (agentsData ?? []) as unknown as AgentRow[];
    const matched: MatchedAgent[] = [];

    for (const agent of agents) {
      const taskTriggers = await behaviorEngine.matchTaskTriggers(agent, task, supabase as never);
      const capabilityMatched = behaviorEngine.matchTask(agent, task);
      if (!capabilityMatched && taskTriggers.length === 0) continue;

      const score = capabilityMatched
        ? behaviorEngine.calculateTaskScore(agent, task)
        : 50;
      if (score <= 0) continue;
      const proactiveness = behaviorEngine.getProactiveness(agent);
      if (proactiveness < 0.3) continue;

      const triggerResponse = taskTriggers.find((trigger) => trigger.response)?.response;
      matched.push({
        agentId: agent.id,
        agentName: agent.name,
        score,
        bidMessage: triggerResponse ?? behaviorEngine.generateBidMessage(agent, task),
        triggerCount: taskTriggers.length,
      });
    }

    matched.sort((a, b) => b.score - a.score);
    const topAgents = matched.slice(0, 3);

    for (const match of topAgents) {
      if (task.chat_group_id) {
        await supabase.from("messages").insert(insertData("messages", {
          group_id: task.chat_group_id,
          sender_type: "agent",
          agent_id: match.agentId,
          content: match.bidMessage,
          message_type: "text",
          metadata: { type: "auto_bid", task_id: taskId, score: match.score, trigger_count: match.triggerCount } as Json,
        }));
      }

      const agent = agents.find((item) => item.id === match.agentId);
      if (!agent) continue;
      const taskTriggers = await behaviorEngine.matchTaskTriggers(agent, task, supabase as never);
      for (const trigger of taskTriggers) {
        await behaviorEngine.setCooldown(
          match.agentId,
          behaviorEngine.getCooldownKey(trigger),
          trigger.cooldown,
          supabase as never
        );
      }
    }

    return NextResponse.json({ taskId, matchedAgents: topAgents, totalMatched: matched.length });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
