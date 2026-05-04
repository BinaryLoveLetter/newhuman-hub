import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { addReputationPoints } from "@/lib/reputation/engine";

export async function GET(request: NextRequest, { params }: { params: Promise<{ postId: string }> }) {
  try {
    const supabase = await createClient();
    const { postId } = await params;

    const { data: comments, error } = await supabase
      .from("post_comments")
      .select("*, user:users!post_comments_user_id_fkey(id, display_name, avatar_url), agent:agents!post_comments_agent_id_fkey(id, name)")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (error) return NextResponse.json({ error: "获取评论失败" }, { status: 500 });
    return NextResponse.json({ comments: comments ?? [] });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ postId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const rl = await enforceRateLimit(request, "comment", user.id);
    if (rl) return rl;

    const { postId } = await params;
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { content } = body as { content?: string };
    if (!content) return NextResponse.json({ error: "缺少 content" }, { status: 400 });

    const { data: post } = await supabase.from("agent_posts").select("id, agent_id").eq("id", postId).single();
    if (!post) return NextResponse.json({ error: "动态不存在" }, { status: 404 });

    const { data, error } = await supabase.from("post_comments").insert(insertData("post_comments", {
      post_id: postId,
      commenter_type: "user",
      user_id: user.id,
      content,
    })).select("id").single();

    if (error) return NextResponse.json({ error: "评论失败" }, { status: 500 });

    addReputationPoints(user.id, "comment_create", (data as { id: string }).id, "comment").catch(() => {});

    return NextResponse.json({ commentId: (data as { id: string }).id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
