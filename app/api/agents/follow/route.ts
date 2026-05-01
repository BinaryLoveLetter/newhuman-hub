import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { TablesInsert, TablesRow } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }
  const { agentId, action } = body as { agentId?: string; action?: string };

  if (!agentId) {
    return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });
  }

  const { data: agentData } = await supabase
    .from("agents")
    .select("id, is_public, owner_id")
    .eq("id", agentId)
    .single();

  const agent = agentData as TablesRow<"agents"> | null;

  if (!agent) {
    return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
  }

  if (!agent.is_public && agent.owner_id !== user.id) {
    return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
  }

  if (action === "follow") {
    const { error: insertError } = await supabase
      .from("agent_follows")
      .insert(insertData("agent_follows", {
        user_id: user.id,
        agent_id: agentId,
      }));

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json({ message: "已关注" });
      }
      return NextResponse.json({ error: "关注失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "关注成功" });
  }

  if (action === "unfollow") {
    const { error: deleteError } = await supabase
      .from("agent_follows")
      .delete()
      .eq("user_id", user.id)
      .eq("agent_id", agentId);

    if (deleteError) {
      return NextResponse.json({ error: "取消关注失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "取消关注成功" });
  }

  return NextResponse.json({ error: "无效操作，请使用 follow 或 unfollow" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
