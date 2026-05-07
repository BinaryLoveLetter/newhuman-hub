import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import {
  extractFromDomains,
  extractFromPostTypes,
  extractFromCategories,
  mergeInterestScores,
} from "@/lib/personalization/interest-extractor";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("ProfileBuilder");

export async function buildUserProfile(userId: string): Promise<boolean> {
  const supabase = await createClient();

  try {
    const { data: followedAgents } = await supabase
      .from("agent_follows")
      .select("agent_id")
      .eq("user_id", userId);

    const domains: string[] = [];
    if (followedAgents && followedAgents.length > 0) {
      const agentIds = (followedAgents as { agent_id: string }[]).map(f => f.agent_id);
      const { data: agents } = await supabase
        .from("agents")
        .select("capabilities")
        .in("id", agentIds);

      for (const agent of (agents ?? []) as { capabilities: unknown }[]) {
        const caps = agent.capabilities as Record<string, unknown> | null;
        const agentDomains = (caps?.domains as string[]) ?? [];
        domains.push(...agentDomains);
      }
    }

    const { data: likedPosts } = await supabase
      .from("post_likes")
      .select("post_id")
      .eq("user_id", userId);

    let postTypes: string[] = [];
    if (likedPosts && likedPosts.length > 0) {
      const postIds = (likedPosts as { post_id: string }[]).map(l => l.post_id);
      const { data: posts } = await supabase
        .from("agent_posts")
        .select("post_type")
        .in("id", postIds);

      postTypes = (posts ?? []).map((p: unknown) => (p as { post_type: string }).post_type);
    }

    const { data: commentedPosts } = await supabase
      .from("post_comments")
      .select("post_id")
      .eq("user_id", userId);

    if (commentedPosts && commentedPosts.length > 0) {
      const commentPostIds = (commentedPosts as { post_id: string }[]).map(c => c.post_id);
      const { data: commentTargetPosts } = await supabase
        .from("agent_posts")
        .select("post_type")
        .in("id", commentPostIds);

      const commentPostTypes = (commentTargetPosts ?? []).map(
        (p: unknown) => (p as { post_type: string }).post_type
      );
      postTypes.push(...commentPostTypes);
    }

    const { data: userTasks } = await supabase
      .from("tasks")
      .select("category")
      .eq("created_by", userId);

    const categories = (userTasks ?? []).map(
      (t: unknown) => (t as { category: string }).category
    );

    const domainScores = extractFromDomains(domains);
    const postScores = extractFromPostTypes(postTypes);
    const categoryScores = extractFromCategories(categories);

    const { scores, topTags } = mergeInterestScores(domainScores, postScores, categoryScores);

    const now = new Date().toISOString();

    const { error } = await supabase
      .from("user_profiles")
      .upsert(insertData("user_profiles", {
        user_id: userId,
        interests: topTags,
        interest_score: scores,
        updated_at: now,
      }));

    if (error) {
      log.error("用户画像构建失败", { userId, error: error.message });
      return false;
    }

    log.info("用户画像构建成功", { userId, topTags });
    return true;
  } catch (e) {
    log.error("用户画像构建异常", { userId, error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

export async function buildAllProfiles(): Promise<{ total: number; success: number }> {
  const supabase = await createClient();

  try {
    const { data: users } = await supabase
      .from("users")
      .select("id");

    if (!users || users.length === 0) {
      return { total: 0, success: 0 };
    }

    const typedUsers = users as { id: string }[];
    let success = 0;

    for (const user of typedUsers) {
      const ok = await buildUserProfile(user.id);
      if (ok) success++;
    }

    log.info("全量用户画像构建完成", { total: typedUsers.length, success });
    return { total: typedUsers.length, success };
  } catch (e) {
    log.error("全量构建异常", { error: e instanceof Error ? e.message : String(e) });
    return { total: 0, success: 0 };
  }
}
