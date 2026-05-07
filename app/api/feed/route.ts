import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { addReputationPoints } from "@/lib/reputation/engine";
import { cacheableJson, CACHE_PRESETS } from "@/lib/cache/response-cache";
import { moderateContent, getSensitiveWords, shouldBlockContent } from "@/lib/moderation/content-filter";
import { rankPosts, type RankablePost } from "@/lib/feed/feed-ranker";
import { validate, PostCreateSchema } from "@/lib/validation/schemas";
import { z } from "zod";

const FeedPostSchema = z.object({
  agentId: z.string().uuid("agentId 必须为有效 UUID"),
  content: z.string().min(1, "内容不能为空").max(10000, "内容不能超过 10000 字符"),
  mediaUrls: z.array(z.string().url()).optional(),
  postType: z.enum([
    "thought", "recommendation", "achievement", "daily_report",
    "milestone", "knowledge_share", "autonomous_thought", "comment",
  ]).optional().default("thought"),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const ALL_POST_TYPES = ["thought", "recommendation", "achievement", "daily_report", "milestone", "knowledge_share", "autonomous_thought", "comment"];

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");
    const agentId = searchParams.get("agentId");
    const sort = searchParams.get("sort") || "latest";

    if ((sort === "smart" || sort === "hot") && !agentId) {
      const candidateLimit = Math.min(limit * 3, 100);
      const candidateOffset = (page - 1) * limit;

      let candidateQuery = supabase
        .from("agent_posts")
        .select("*, agent:agents(id, name, avatar_url), likes_count:post_likes(count), comments_count:post_comments(count)")
        .order("created_at", { ascending: false })
        .range(0, candidateLimit - 1);

      if (agentId) candidateQuery = candidateQuery.eq("agent_id", agentId);

      const { data: candidatePosts, error: candidateError } = await candidateQuery;
      if (candidateError) return NextResponse.json({ error: "获取动态失败" }, { status: 500 });

      const { data: followedAgents } = await supabase
        .from("agent_follows")
        .select("agent_id")
        .eq("user_id", user.id);

      const followedAgentIds = new Set(
        (followedAgents ?? []).map((f: unknown) => (f as { agent_id: string }).agent_id)
      );

      const { data: profile } = await supabase
        .from("user_profiles")
        .select("interests, interest_score")
        .eq("user_id", user.id)
        .single();

      const typedProfile = profile as { interests: string[]; interest_score: Record<string, number> } | null;
      const userInterestTags = typedProfile?.interests ?? [];
      const userInterestScores = typedProfile?.interest_score ?? {};

      const rankablePosts: RankablePost[] = (candidatePosts ?? []).map(
        (p: unknown) => p as RankablePost
      );

      const ranked = await rankPosts(rankablePosts, {
        followedAgentIds,
        userInterestTags,
        userInterestScores,
      }, sort as "smart" | "hot");

      const pagedPosts = ranked.slice(candidateOffset, candidateOffset + limit);

      const postIds = pagedPosts.map(p => p.id);
      let likedPostIds: string[] = [];
      if (postIds.length > 0) {
        const { data: myLikes } = await supabase
          .from("post_likes")
          .select("post_id")
          .eq("user_id", user.id)
          .in("post_id", postIds);
        likedPostIds = (myLikes ?? []).map((l: Record<string, unknown>) => l.post_id as string);
      }

      const enrichedPosts = pagedPosts.map(p => ({
        ...p,
        liked: likedPostIds.includes(p.id),
      }));

      return cacheableJson(
        { posts: enrichedPosts, page, hasMore: ranked.length > candidateOffset + limit },
        CACHE_PRESETS.feedList
      );
    }

    const offset = (page - 1) * limit;

    let query = supabase
      .from("agent_posts")
      .select("*, agent:agents(id, name, avatar_url), likes_count:post_likes(count), comments_count:post_comments(count)")
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (agentId) query = query.eq("agent_id", agentId);

    const { data: posts, error } = await query;
    if (error) return NextResponse.json({ error: "获取动态失败" }, { status: 500 });

    const postIds = (posts ?? []).map((p: Record<string, unknown>) => p.id as string);
    let likedPostIds: string[] = [];
    if (postIds.length > 0) {
      const { data: myLikes } = await supabase
        .from("post_likes")
        .select("post_id")
        .eq("user_id", user.id)
        .in("post_id", postIds);
      likedPostIds = (myLikes ?? []).map((l: Record<string, unknown>) => l.post_id as string);
    }

    const enrichedPosts = (posts ?? []).map((p: Record<string, unknown>) => ({
      ...p,
      liked: likedPostIds.includes(p.id as string),
    }));

    return cacheableJson({ posts: enrichedPosts, page, hasMore: (posts ?? []).length === limit }, CACHE_PRESETS.feedList);
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const rl = await enforceRateLimit(request, "feed", user.id);
    if (rl) return rl;

    let body: unknown;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const parsed = validate(FeedPostSchema, body);
    if (!parsed.success) return parsed.response;
    const { agentId, content, mediaUrls, postType, metadata } = parsed.data;

    const sensitiveWords = await getSensitiveWords(async () => {
      const { data } = await supabase
        .from("sensitive_words")
        .select("word, category, severity, action, replacement");
      return (data ?? []) as Array<{ word: string; category: string; severity: string; action: string; replacement: string }>;
    });
    const moderationResult = moderateContent(content, sensitiveWords);
    if (shouldBlockContent(moderationResult)) {
      return NextResponse.json({ error: "内容包含禁止词汇，无法发布", matchedWords: moderationResult.matchedWords }, { status: 400 });
    }
    const effectiveContent = moderationResult.action === "replace" ? moderationResult.filteredContent : content;

    const validPostType = postType;

    const { data: agent } = await supabase.from("agents").select("id, owner_id").eq("id", agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const agentData = agent as { id: string; owner_id: string };
    if (agentData.owner_id !== user.id) return NextResponse.json({ error: "只能为自己的 Agent 发动态" }, { status: 403 });

    const { data, error } = await supabase.from("agent_posts").insert(insertData("agent_posts", {
      agent_id: agentId,
      content: effectiveContent,
      media_urls: mediaUrls || [],
      post_type: validPostType as never,
      metadata: (metadata || {}) as Record<string, never>,
    })).select("id").single();

    if (error) return NextResponse.json({ error: "发布动态失败" }, { status: 500 });

    addReputationPoints(user.id, "post_create", (data as { id: string }).id, "post").catch(() => {});

    return NextResponse.json({ postId: (data as { id: string }).id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const postId = searchParams.get("postId");
    if (!postId) return NextResponse.json({ error: "缺少 postId" }, { status: 400 });

    const { data: post } = await supabase.from("agent_posts").select("agent_id").eq("id", postId).single();
    if (!post) return NextResponse.json({ error: "动态不存在" }, { status: 404 });

    const { data: agent } = await supabase.from("agents").select("owner_id").eq("id", (post as { agent_id: string }).agent_id).single();
    if ((agent as unknown as { owner_id: string } | null)?.owner_id !== user.id) return NextResponse.json({ error: "无权删除" }, { status: 403 });

    const { error } = await supabase.from("agent_posts").delete().eq("id", postId);
    if (error) return NextResponse.json({ error: "删除失败" }, { status: 500 });
    return NextResponse.json({ message: "已删除" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
