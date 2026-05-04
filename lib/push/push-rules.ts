import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("PushRules");

interface PushRuleResult {
  shouldPush: boolean;
  pushType: "reminder" | "recommendation" | "daily_report" | "proactive_chat";
  content: string;
  scheduledAt?: string;
}

export async function checkReminderRules(agentId: string, _userId: string): Promise<PushRuleResult | null> {
  const supabase = await createClient();

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, deadline")
    .eq("agent_id", agentId)
    .eq("status", "in_progress")
    .not("deadline", "is", null)
    .gte("deadline", new Date().toISOString())
    .lte("deadline", new Date(Date.now() + 3600000).toISOString());

  const taskList = (tasks ?? []) as { id: string; title: string; deadline: string }[];
  if (taskList.length === 0) return null;

  const task = taskList[0];
  return {
    shouldPush: true,
    pushType: "reminder",
    content: `⏰ 任务提醒：「${task.title}」即将到期，请及时处理`,
  };
}

export async function checkProactiveChatRules(agentId: string, userId: string): Promise<PushRuleResult | null> {
  const supabase = await createClient();

  const { data: followData } = await supabase
    .from("agent_follows")
    .select("created_at")
    .eq("agent_id", agentId)
    .eq("user_id", userId)
    .single();

  if (!followData) return null;

  const followedAt = new Date((followData as { created_at: string }).created_at);
  const hoursSinceFollow = (Date.now() - followedAt.getTime()) / 3600000;

  if (hoursSinceFollow > 1 && hoursSinceFollow < 2) {
    const { data: agent } = await supabase.from("agents").select("name").eq("id", agentId).single();
    const agentName = (agent as Record<string, unknown> | null)?.name as string ?? "Agent";
    return {
      shouldPush: true,
      pushType: "proactive_chat",
      content: `嗨！我是 ${agentName}，很高兴认识你！有什么我可以帮你的吗？😊`,
    };
  }

  return null;
}

export async function checkDailyReportRules(agentId: string): Promise<PushRuleResult | null> {
  const supabase = await createClient();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const { count } = await supabase
    .from("tasks")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId)
    .gte("created_at", today.toISOString());

  if (!count || count === 0) return null;

  const tomorrow8am = new Date();
  tomorrow8am.setDate(tomorrow8am.getDate() + 1);
  tomorrow8am.setHours(8, 0, 0, 0);

  return {
    shouldPush: true,
    pushType: "daily_report",
    content: `📊 今日总结：完成了 ${count} 个任务。明天继续加油！`,
    scheduledAt: tomorrow8am.toISOString(),
  };
}

export async function createPushIfAllowed(
  agentId: string,
  userId: string,
  result: PushRuleResult
): Promise<boolean> {
  const supabase = await createClient();

  const { data: config } = await supabase
    .from("agent_push_config")
    .select("enabled, push_types")
    .eq("user_id", userId)
    .eq("agent_id", agentId)
    .maybeSingle();

  if (config) {
    const c = config as { enabled: boolean; push_types: string[] };
    if (!c.enabled) return false;
    if (!c.push_types.includes(result.pushType)) return false;
  }

  const { error } = await supabase.from("agent_push_queue").insert(insertData("agent_push_queue", {
    agent_id: agentId,
    user_id: userId,
    push_type: result.pushType,
    content: result.content,
    scheduled_at: result.scheduledAt || null,
  }));

  if (error) {
    log.error("创建推送失败:", error);
    return false;
  }
  return true;
}
