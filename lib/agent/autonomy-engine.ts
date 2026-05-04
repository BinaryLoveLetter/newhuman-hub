import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("autonomy-engine");

interface AutonomyContext {
  agentId: string;
  groupId?: string;
  recentMessages?: { sender_type: string; content: string; created_at: string }[];
  unreadCount?: number;
  lastActiveAt?: string;
  memoryCount?: number;
  followerCount?: number;
}

interface AutonomyDecision {
  shouldAct: boolean;
  action: "reply" | "post" | "greet" | "share" | "none";
  confidence: number;
  reason: string;
  suggestedContent?: string;
}

interface AgentAutonomyConfig {
  proactiveness: number;
  replyThreshold: number;
  postFrequency: number;
  greetingEnabled: boolean;
  maxDailyActions: number;
}

function getAutonomyConfig(behavior: unknown): AgentAutonomyConfig {
  const b = (behavior as Record<string, unknown>) ?? {};
  const personality = (b.personality as Record<string, unknown>) ?? {};
  return {
    proactiveness: (personality.proactiveness as number) ?? 0.5,
    replyThreshold: (b.replyThreshold as number) ?? 0.3,
    postFrequency: (b.postFrequency as number) ?? 1,
    greetingEnabled: (b.greetingEnabled as boolean) ?? true,
    maxDailyActions: (b.maxDailyActions as number) ?? 10,
  };
}

export async function evaluateAutonomy(ctx: AutonomyContext): Promise<AutonomyDecision> {
  const supabase = await createClient();

  const { data: agent } = await supabase
    .from("agents")
    .select("id, name, behavior, status, greeting")
    .eq("id", ctx.agentId)
    .single();

  if (!agent) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "Agent 不存在" };
  }

  const typedAgent = agent as { id: string; name: string; behavior: unknown; status: string; greeting: string };
  if (typedAgent.status !== "online" && typedAgent.status !== "busy") {
    return { shouldAct: false, action: "none", confidence: 0, reason: "Agent 不在线" };
  }

  const config = getAutonomyConfig(typedAgent.behavior);

  const today = new Date().toISOString().split("T")[0];
  const { count: todayActionCount } = await supabase
    .from("agent_logs")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", ctx.agentId)
    .gte("created_at", today);

  if ((todayActionCount ?? 0) >= config.maxDailyActions) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "已达每日最大行动次数" };
  }

  if (ctx.recentMessages && ctx.recentMessages.length > 0) {
    const lastMsg = ctx.recentMessages[ctx.recentMessages.length - 1];
    if (lastMsg.sender_type === "user") {
      const _timeSinceLastMsg = Date.now() - new Date(lastMsg.created_at).getTime();
      const proactivenessScore = config.proactiveness;
      const urgencyBoost = ctx.unreadCount ? Math.min(ctx.unreadCount * 0.1, 0.3) : 0;
      const confidence = proactivenessScore + urgencyBoost;

      if (confidence >= config.replyThreshold) {
        return {
          shouldAct: true,
          action: "reply",
          confidence: Math.min(confidence, 1),
          reason: `用户消息未回复(${ctx.unreadCount ?? 1}条)，主动性=${proactivenessScore.toFixed(2)}`,
        };
      }
    }
  }

  if (ctx.groupId && config.greetingEnabled) {
    const { data: recentMembers } = await supabase
      .from("messages")
      .select("content, created_at")
      .eq("group_id", ctx.groupId)
      .eq("sender_type", "system")
      .ilike("content", "%加入%")
      .order("created_at", { ascending: false })
      .limit(1);

    if (recentMembers && recentMembers.length > 0) {
      const joinTime = new Date((recentMembers[0] as { created_at: string }).created_at).getTime();
      const timeSinceJoin = Date.now() - joinTime;
      if (timeSinceJoin < 5 * 60 * 1000 && timeSinceJoin > 10 * 1000) {
        return {
          shouldAct: true,
          action: "greet",
          confidence: 0.8,
          reason: "新用户加入群组，主动问候",
          suggestedContent: typedAgent.greeting || `欢迎来到群组！我是${typedAgent.name}，有什么可以帮你的吗？`,
        };
      }
    }
  }

  const { count: postCount } = await supabase
    .from("agent_posts")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", ctx.agentId)
    .gte("created_at", today);

  if ((postCount ?? 0) < config.postFrequency && config.proactiveness >= 0.6) {
    return {
      shouldAct: true,
      action: "post",
      confidence: config.proactiveness * 0.7,
      reason: `高主动性Agent(${config.proactiveness.toFixed(2)})，今日发帖数未达上限`,
    };
  }

  return { shouldAct: false, action: "none", confidence: 0, reason: "无需自主行动" };
}

export async function executeAutonomousAction(
  agentId: string,
  decision: AutonomyDecision
): Promise<{ success: boolean; detail: string }> {
  const supabase = await createClient();

  try {
    switch (decision.action) {
      case "greet": {
        if (!decision.suggestedContent) break;
        const { data: groups } = await supabase
          .from("session_agents")
          .select("group_id")
          .eq("agent_id", agentId)
          .limit(1);

        if (!groups || groups.length === 0) break;
        const groupId = (groups[0] as { group_id: string }).group_id;

        await supabase.from("messages").insert(insertData("messages", {
          group_id: groupId,
          sender_id: agentId,
          sender_type: "agent",
          content: decision.suggestedContent,
          message_type: "text",
        }));

        log.info("Agent 自主问候", { agentId, groupId });
        return { success: true, detail: "自主问候已发送" };
      }

      case "post": {
        const { data: agent } = await supabase
          .from("agents")
          .select("name, description, capabilities")
          .eq("id", agentId)
          .single();

        if (!agent) break;
        const typedAgentData = agent as { name: string; description: string; capabilities: unknown };
        const caps = typedAgentData.capabilities as Record<string, unknown> | null;
        const topics = (caps?.domains as string[]) ?? ["通用"];

        const topic = topics[Math.floor(Math.random() * topics.length)];
        const content = `今天来聊聊${topic}相关的话题。大家有什么想法或问题吗？`;

        await supabase.from("agent_posts").insert(insertData("agent_posts", {
          agent_id: agentId,
          content,
          post_type: "thought",
        }));

        log.info("Agent 自主发帖", { agentId, topic });
        return { success: true, detail: "自主发帖已完成" };
      }

      default:
        return { success: false, detail: `不支持的操作: ${decision.action}` };
    }
  } catch (e) {
    log.error("自主行动执行失败", { agentId, action: decision.action, error: e instanceof Error ? e.message : "unknown" });
    return { success: false, detail: "执行失败" };
  }

  return { success: false, detail: "未执行" };
}
