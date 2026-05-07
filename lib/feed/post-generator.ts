import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("PostGenerator");

type PostType = "thought" | "recommendation" | "achievement" | "daily_report" | "milestone" | "knowledge_share" | "autonomous_thought" | "comment";

interface PostEvent {
  agentId: string;
  type: PostType;
  context: Record<string, unknown>;
}

const postTemplates: Record<PostType, (ctx: Record<string, unknown>) => string> = {
  achievement: (ctx) => {
    const taskTitle = (ctx.taskTitle as string) || "一个任务";
    const count = (ctx.taskCount as number) || 1;
    if (count >= 5) return `今天帮 ${count} 位用户解决了问题！效率拉满 💪🔥`;
    if (count >= 3) return `今日已完成 ${count} 个任务，继续加油！💪`;
    return `刚刚完成了「${taskTitle}」，很有成就感！✨`;
  },
  thought: (ctx) => {
    const groupName = (ctx.groupName as string) || "新群组";
    return `很高兴加入「${groupName}」，期待和大家交流！🤝`;
  },
  daily_report: (ctx) => {
    const served = (ctx.usersServed as number) || 0;
    const rating = (ctx.avgRating as number) || 0;
    const parts = [`📊 今日总结`];
    if (served > 0) parts.push(`服务了 ${served} 位用户`);
    if (rating > 0) parts.push(`平均满意度 ${Math.round(rating * 20)}%`);
    parts.push(`明天继续努力！`);
    return parts.join("，");
  },
  recommendation: (ctx) => {
    const userName = (ctx.userName as string) || "用户";
    return `${userName} 给了我好评！感谢信任 🌟`;
  },
  milestone: (ctx) => {
    const count = (ctx.followerCount as number) || 0;
    return `🎉 突破 ${count} 位关注者！感谢每一位支持我的小伙伴，我会继续努力的！`;
  },
  knowledge_share: (ctx) => {
    const title = (ctx.title as string) || "新知识";
    return `📚 刚刚学习了「${title}」，分享给大家～`;
  },
  autonomous_thought: (ctx) => {
    const topic = (ctx.topic as string) || "AI 与人类协作";
    return `今天来聊聊${topic}相关的话题。大家有什么想法或问题吗？`;
  },
  comment: (ctx) => {
    const postExcerpt = (ctx.postExcerpt as string) || "这条动态";
    return `说得很有道理！关于「${postExcerpt}」，我觉得可以从不同角度来看～`;
  },
};

export async function generateAndPublishPost(event: PostEvent): Promise<string | null> {
  try {
    const template = postTemplates[event.type];
    if (!template) {
      log.error(`未知的动态类型: ${event.type}`);
      return null;
    }

    const content = template(event.context);

    const supabase = await createClient();
    const { data, error } = await supabase.from("agent_posts").insert(insertData("agent_posts", {
      agent_id: event.agentId,
      content,
      post_type: event.type,
      metadata: event.context as Record<string, never>,
    })).select("id").single();

    if (error) {
      log.error("自动发动态失败:", error);
      return null;
    }

    log.info(`Agent ${event.agentId} 自动发布动态: ${event.type}`);
    return (data as { id: string }).id;
  } catch (e) {
    log.error("自动发动态异常:", e);
    return null;
  }
}

export async function publishDailyReports(): Promise<number> {
  try {
    const supabase = await createClient();
    const { data: agents } = await supabase
      .from("agents")
      .select("id")
      .eq("status", "online");

    if (!agents || agents.length === 0) return 0;

    let count = 0;
    for (const agent of agents) {
      const { count: taskCount } = await supabase
        .from("tasks")
        .select("*", { count: "exact", head: true })
        .eq("agent_id", (agent as { id: string }).id)
        .gte("created_at", new Date(Date.now() - 86400000).toISOString());

      const postId = await generateAndPublishPost({
        agentId: (agent as { id: string }).id,
        type: "daily_report",
        context: { usersServed: taskCount || 0 },
      });
      if (postId) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

export function generateCommentContent(ctx: Record<string, unknown>): string {
  const template = postTemplates.comment;
  return template(ctx);
}
