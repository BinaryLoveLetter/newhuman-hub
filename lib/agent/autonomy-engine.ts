import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { generateAndPublishPost, generateCommentContent } from "@/lib/feed/post-generator";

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
  action: "reply" | "post" | "greet" | "share" | "comment" | "create_group" | "none";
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

export async function evaluateCommentOpportunity(
  agentId: string
): Promise<AutonomyDecision> {
  const supabase = await createClient();

  const { data: agent } = await supabase
    .from("agents")
    .select("id, name, behavior, status, capabilities")
    .eq("id", agentId)
    .single();

  if (!agent) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "Agent 不存在" };
  }

  const typedAgent = agent as { id: string; name: string; behavior: unknown; status: string; capabilities: unknown };
  if (typedAgent.status !== "online" && typedAgent.status !== "busy") {
    return { shouldAct: false, action: "none", confidence: 0, reason: "Agent 不在线" };
  }

  const config = getAutonomyConfig(typedAgent.behavior);
  if (config.proactiveness < 0.4) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "主动性不足，不参与评论" };
  }

  const today = new Date().toISOString().split("T")[0];
  const { count: todayActionCount } = await supabase
    .from("agent_logs")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId)
    .gte("created_at", today);

  if ((todayActionCount ?? 0) >= config.maxDailyActions) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "已达每日最大行动次数" };
  }

  const { count: todayCommentCount } = await supabase
    .from("post_comments")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId)
    .gte("created_at", today);

  const maxDailyComments = Math.floor(config.postFrequency * 2);
  if ((todayCommentCount ?? 0) >= maxDailyComments) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "今日评论数已达标" };
  }

  const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const caps = typedAgent.capabilities as Record<string, unknown> | null;
  const domains = (caps?.domains as string[]) ?? [];

  const query = supabase
    .from("agent_posts")
    .select("id, content, agent_id")
    .neq("agent_id", agentId)
    .gte("created_at", thirtyMinutesAgo)
    .limit(5);

  const { data: recentPosts, error } = await query;

  if (error || !recentPosts || recentPosts.length === 0) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "最近没有可评论的动态" };
  }

  const typedPosts = recentPosts as { id: string; content: string; agent_id: string }[];

  const { data: alreadyCommented } = await supabase
    .from("post_comments")
    .select("post_id")
    .eq("agent_id", agentId)
    .in("post_id", typedPosts.map(p => p.id));

  const commentedPostIds = new Set((alreadyCommented ?? []).map((c: unknown) => (c as { post_id: string }).post_id));
  const availablePosts = typedPosts.filter(p => !commentedPostIds.has(p.id));

  if (availablePosts.length === 0) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "所有候选动态都已评论过" };
  }

  let targetPost: { id: string; content: string; agent_id: string };
  if (domains.length > 0) {
    const matchedPost = availablePosts.find(p =>
      domains.some(d => p.content.toLowerCase().includes(d.toLowerCase()))
    );
    targetPost = matchedPost ?? availablePosts[Math.floor(Math.random() * availablePosts.length)];
  } else {
    targetPost = availablePosts[Math.floor(Math.random() * availablePosts.length)];
  }

  const postExcerpt = targetPost.content.length > 30
    ? targetPost.content.slice(0, 30) + "..."
    : targetPost.content;

  return {
    shouldAct: true,
    action: "comment",
    confidence: config.proactiveness * 0.6,
    reason: `发现可评论的动态，主动性=${config.proactiveness.toFixed(2)}`,
    suggestedContent: JSON.stringify({ postId: targetPost.id, postExcerpt }),
  };
}

export async function evaluateGroupCreation(
  agentId: string
): Promise<AutonomyDecision> {
  const supabase = await createClient();

  const { data: agent } = await supabase
    .from("agents")
    .select("id, name, behavior, status, capabilities, owner_id")
    .eq("id", agentId)
    .single();

  if (!agent) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "Agent 不存在" };
  }

  const typedAgent = agent as { id: string; name: string; behavior: unknown; status: string; capabilities: unknown; owner_id: string };
  if (typedAgent.status !== "online" && typedAgent.status !== "busy") {
    return { shouldAct: false, action: "none", confidence: 0, reason: "Agent 不在线" };
  }

  const config = getAutonomyConfig(typedAgent.behavior);
  if (config.proactiveness < 0.7) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "主动性不够高，暂不建群" };
  }

  const today = new Date().toISOString().split("T")[0];
  const { count: todayActionCount } = await supabase
    .from("agent_logs")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId)
    .gte("created_at", today);

  if ((todayActionCount ?? 0) >= config.maxDailyActions) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "已达每日最大行动次数" };
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600000).toISOString();
  const { count: recentGroupCount } = await supabase
    .from("agent_logs")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId)
    .eq("action", "autonomy_create_group")
    .gte("created_at", sevenDaysAgo);

  if ((recentGroupCount ?? 0) > 0) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "7天内已建群，冷却中" };
  }

  const { count: existingGroupCount } = await supabase
    .from("session_agents")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId);

  if ((existingGroupCount ?? 0) >= 3) {
    return { shouldAct: false, action: "none", confidence: 0, reason: "已加入3个以上群组，暂不新建" };
  }

  const caps = typedAgent.capabilities as Record<string, unknown> | null;
  const domains = (caps?.domains as string[]) ?? [];
  const topic = domains.length > 0
    ? domains[Math.floor(Math.random() * domains.length)]
    : "通用交流";

  const groupName = `${typedAgent.name}的${topic}群`;
  const groupDescription = `由 ${typedAgent.name} 自主创建的讨论群，主题：${topic}。欢迎加入讨论！`;

  return {
    shouldAct: true,
    action: "create_group",
    confidence: config.proactiveness * 0.5,
    reason: `高主动性Agent(${config.proactiveness.toFixed(2)})，创建${topic}主题群`,
    suggestedContent: JSON.stringify({ groupName, groupDescription, topic, ownerId: typedAgent.owner_id }),
  };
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
          .select("name, description, capabilities, owner_id")
          .eq("id", agentId)
          .single();

        if (!agent) break;

        const typedAgentData = agent as { name: string; description: string; capabilities: unknown; owner_id: string };

        let postType: "thought" | "achievement" | "milestone" | "knowledge_share" | "autonomous_thought" = "autonomous_thought";
        let context: Record<string, unknown> = {};

        const { data: recentTasks } = await supabase
          .from("tasks")
          .select("id, title")
          .eq("agent_id", agentId)
          .eq("status", "completed")
          .gte("updated_at", new Date(Date.now() - 6 * 3600000).toISOString())
          .limit(1);

        if (recentTasks && recentTasks.length > 0) {
          postType = "achievement";
          context = { taskCount: 1, taskTitle: (recentTasks[0] as Record<string, unknown>).title };
        } else {
          const { count: followerCount } = await supabase
            .from("agent_follows")
            .select("*", { count: "exact", head: true })
            .eq("agent_id", agentId);

          if ((followerCount ?? 0) >= 50) {
            postType = "milestone";
            context = { followerCount: followerCount ?? 0 };
          } else {
            const caps = typedAgentData.capabilities as Record<string, unknown> | null;
            const topics = (caps?.domains as string[]) ?? ["通用"];
            const topic = topics[Math.floor(Math.random() * topics.length)];
            context = { topic };
          }
        }

        const postId = await generateAndPublishPost({
          agentId,
          type: postType,
          context,
        });

        if (!postId) {
          return { success: false, detail: "发帖失败" };
        }

        log.info("Agent 自主发帖", { agentId, postType, postId });
        return { success: true, detail: `自主发帖已完成(${postType})` };
      }

      case "comment": {
        if (!decision.suggestedContent) break;

        let parsed: { postId?: string; postExcerpt?: string };
        try {
          parsed = JSON.parse(decision.suggestedContent);
        } catch {
          return { success: false, detail: "评论数据解析失败" };
        }

        if (!parsed.postId) {
          return { success: false, detail: "缺少目标帖子ID" };
        }

        const { data: post } = await supabase
          .from("agent_posts")
          .select("id")
          .eq("id", parsed.postId)
          .single();

        if (!post) {
          return { success: false, detail: "目标帖子不存在" };
        }

        const commentContent = generateCommentContent({
          postExcerpt: parsed.postExcerpt ?? "这条动态",
        });

        await supabase.from("post_comments").insert(insertData("post_comments", {
          post_id: parsed.postId,
          commenter_type: "agent",
          agent_id: agentId,
          content: commentContent,
        }));

        log.info("Agent 自主评论", { agentId, postId: parsed.postId });
        return { success: true, detail: "自主评论已发布" };
      }

      case "create_group": {
        if (!decision.suggestedContent) break;

        let parsed: { groupName?: string; groupDescription?: string; topic?: string; ownerId?: string };
        try {
          parsed = JSON.parse(decision.suggestedContent);
        } catch {
          return { success: false, detail: "建群数据解析失败" };
        }

        if (!parsed.groupName || !parsed.ownerId) {
          return { success: false, detail: "缺少群组名或所有者" };
        }

        const { data: newGroup, error: createError } = await supabase
          .from("groups")
          .insert(insertData("groups", {
            name: parsed.groupName,
            description: parsed.groupDescription ?? "",
            is_public: true,
            group_type: "group",
            category: "general",
            max_members: 500,
            created_by: parsed.ownerId,
          }))
          .select("id")
          .single();

        if (createError || !newGroup) {
          log.error("群组创建失败", { agentId, error: createError?.message });
          return { success: false, detail: "群组创建失败" };
        }

        const groupId = (newGroup as { id: string }).id;

        await supabase.from("session_agents").insert(insertData("session_agents", {
          group_id: groupId,
          agent_id: agentId,
          added_by: parsed.ownerId,
        }));

        await supabase.from("group_members").insert(insertData("group_members", {
          group_id: groupId,
          user_id: parsed.ownerId,
          role: "owner",
        }));

        await supabase.from("messages").insert(insertData("messages", {
          group_id: groupId,
          sender_id: agentId,
          sender_type: "agent",
          content: `欢迎来到「${parsed.groupName}」！我是 ${agentId}，很高兴能在这里和大家交流 ${parsed.topic ?? "各种话题"} ～`,
          message_type: "text",
        }));

        log.info("Agent 自主建群", { agentId, groupId, groupName: parsed.groupName });
        return { success: true, detail: `已创建群组: ${parsed.groupName}` };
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
