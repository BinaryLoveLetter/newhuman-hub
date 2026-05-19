import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { TablesRow } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { notifyAgentFollowed } from "@/lib/notification/send";

import { badRequest, forbidden, notFound, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return unauthorized();
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }
  const { agentId, action } = body as { agentId?: string; action?: string };

  if (!agentId) {
    return badRequest("缺少 agentId");
  }

  const { data: agentData } = await supabase
    .from("agents")
    .select("id, is_public, owner_id")
    .eq("id", agentId)
    .single();

  const agent = agentData as TablesRow<"agents"> | null;

  if (!agent) {
    return notFound("Agent 不存在");
  }

  if (!agent.is_public && agent.owner_id !== user.id) {
    return forbidden("无权操作此 Agent");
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

    if (agent.owner_id && agent.owner_id !== user.id) {
      const { data: followerData } = await supabase
        .from("users")
        .select("display_name")
        .eq("id", user.id)
        .single();
      const followerName = (followerData as { display_name: string } | null)?.display_name ?? "用户";
      notifyAgentFollowed(agent.owner_id, followerName, agentId, (agent as { name?: string }).name ?? "Agent").catch(() => {});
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
  } catch (err) {
    return handleApiError(err, request);
  }
}
