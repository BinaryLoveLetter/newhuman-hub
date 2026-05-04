import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { addReputationPoints } from "@/lib/reputation/engine";

export async function POST(request: NextRequest, { params }: { params: Promise<{ postId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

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
      if (error) return NextResponse.json({ error: "取消点赞失败" }, { status: 500 });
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

    return NextResponse.json({ liked: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
