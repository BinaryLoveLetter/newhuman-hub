import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { addReputationPoints } from "@/lib/reputation/engine";
import { notifyPostLiked } from "@/lib/notification/send";

import { internalError, unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function POST(request: NextRequest, { params }: { params: Promise<{ postId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const rl = await enforceRateLimit(request, "like", user.id);
    if (rl) return rl;

    const { postId } = await params;

    const { data: existing } = await supabase
      .from("post_likes")
      .select("id")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase.from("post_likes").delete().eq("id", (existing as { id: string }).id);
      if (error) return internalError("取消点赞失败");
      return NextResponse.json({ liked: false });
    }

    const { error } = await supabase.from("post_likes").insert(insertData("post_likes", {
      post_id: postId,
      user_id: user.id,
    }));

    if (error) {
      if (error.code === "23505") return NextResponse.json({ liked: true });
      return NextResponse.json({ error: "点赞失败" }, { status: 500 });
    }

    addReputationPoints(user.id, "post_liked", postId, "post").catch(() => {});

    // 查询帖子作者并发送通知
    (async () => {
      try {
        const { data: post } = await supabase
          .from("posts")
          .select("user_id")
          .eq("id", postId)
          .maybeSingle();
        if (post) {
          const authorId = (post as { user_id: string }).user_id;
          if (authorId && authorId !== user.id) {
            const { data: liker } = await supabase
              .from("users")
              .select("display_name")
              .eq("id", user.id)
              .single();
            const likerName = (liker as { display_name: string } | null)?.display_name ?? "用户";
            notifyPostLiked(authorId, likerName, postId);
          }
        }
      } catch { /* 静默 */ }
    })();

    return NextResponse.json({ liked: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err, request);
  }
}
