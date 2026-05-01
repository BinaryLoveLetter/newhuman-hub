import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { agentId, targetUserId, pushType, content, scheduledAt } = body as {
      agentId?: string; targetUserId?: string; pushType?: string; content?: string; scheduledAt?: string;
    };
    if (!agentId || !targetUserId || !pushType || !content) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }

    const { data: agent } = await supabase.from("agents").select("owner_id").eq("id", agentId).single();
    if ((agent as unknown as { owner_id: string } | null)?.owner_id !== user.id) {
      return NextResponse.json({ error: "只能为自己的 Agent 创建推送" }, { status: 403 });
    }

    const { data: config } = await supabase
      .from("agent_push_config")
      .select("enabled, push_types")
      .eq("user_id", targetUserId)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (config) {
      const c = config as { enabled: boolean; push_types: string[] };
      if (!c.enabled) return NextResponse.json({ error: "用户已关闭此 Agent 的推送" }, { status: 403 });
      if (!c.push_types.includes(pushType)) return NextResponse.json({ error: "用户未开启此推送类型" }, { status: 403 });
    }

    const validPushType = pushType as "reminder" | "recommendation" | "daily_report" | "proactive_chat";

    const { error } = await supabase.from("agent_push_queue").insert(insertData("agent_push_queue", {
      agent_id: agentId,
      user_id: targetUserId,
      push_type: validPushType,
      content,
      scheduled_at: scheduledAt || null,
    }));

    if (error) return NextResponse.json({ error: "创建推送失败" }, { status: 500 });
    return NextResponse.json({ message: "推送已创建" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
