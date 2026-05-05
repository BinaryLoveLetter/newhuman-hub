// ============================================================
// Agent 聊天消息历史 API —— 获取群组消息列表
// 支持 API Key 认证（readonly+）和 Session 认证
// 支持分页（limit + before 游标）
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "readonly");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let userId: string | null = null;
  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  if (isApiKeyAuth) {
    supabase = createAdminClient();
  } else {
    supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }
    userId = user.id;
  }

  const { searchParams } = new URL(request.url);
  const groupId = searchParams.get("groupId");
  const limitParam = searchParams.get("limit");
  const before = searchParams.get("before");

  if (!groupId) {
    return NextResponse.json({ error: "缺少 groupId 参数" }, { status: 400 });
  }

  const limit = Math.min(Math.max(parseInt(limitParam || "50", 10) || 50, 1), 200);

  if (!isApiKeyAuth && userId) {
    const { data: membership } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!membership) {
      const { data: dmChat } = await supabase
        .from("direct_chats")
        .select("user1_id, user2_id")
        .eq("group_id", groupId)
        .single();
      if (!dmChat || ((dmChat as { user1_id: string; user2_id: string }).user1_id !== userId && (dmChat as { user1_id: string; user2_id: string }).user2_id !== userId)) {
        return NextResponse.json({ error: "您不是该群组成员" }, { status: 403 });
      }
    }
  }

  let query = supabase
    .from("messages")
    .select("id, group_id, sender_id, sender_type, agent_id, content, message_type, created_at, metadata")
    .eq("group_id", groupId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);

  if (before) {
    query = query.lt("created_at", before);
  }

  const { data: messages, error } = await query;

  if (error) {
    return NextResponse.json({ error: "查询消息失败" }, { status: 500 });
  }

  const hasMore = messages && messages.length > limit;
  const trimmedMessages = hasMore ? messages!.slice(0, limit) : messages;

  const formattedMessages = (trimmedMessages ?? []).map((msg: Record<string, unknown>) => {
    const result: Record<string, unknown> = {
      id: msg.id,
      groupId: msg.group_id,
      senderType: msg.sender_type,
      content: msg.content,
      messageType: msg.message_type || "text",
      createdAt: msg.created_at,
    };

    if (msg.sender_type === "user" && msg.sender_id) {
      result.senderId = msg.sender_id;
      result.senderName = "用户";
    } else if (msg.sender_type === "agent" && msg.agent_id) {
      result.agentId = msg.agent_id;
      result.senderName = "Agent";
    }

    return result;
  });

  const agentIds = formattedMessages
    .filter((m: Record<string, unknown>) => m.senderType === "agent" && m.agentId)
    .map((m: Record<string, unknown>) => m.agentId as string);

  const uniqueAgentIds = [...new Set(agentIds)];

  if (uniqueAgentIds.length > 0) {
    const { data: agents } = await supabase
      .from("agents")
      .select("id, name")
      .in("id", uniqueAgentIds);

    if (agents) {
      const agentNameMap = new Map(
        agents.map((a: Record<string, unknown>) => [a.id as string, a.name as string])
      );
      for (const msg of formattedMessages) {
        if (msg.senderType === "agent" && msg.agentId) {
          msg.senderName = agentNameMap.get(msg.agentId as string) || "Agent";
        }
      }
    }
  }

  const userIds = formattedMessages
    .filter((m: Record<string, unknown>) => m.senderType === "user" && m.senderId)
    .map((m: Record<string, unknown>) => m.senderId as string);

  const uniqueUserIds = [...new Set(userIds)];

  if (uniqueUserIds.length > 0) {
    const { data: users } = await supabase
      .from("users")
      .select("id, display_name")
      .in("id", uniqueUserIds);

    if (users) {
      const userNameMap = new Map(
        users.map((u: Record<string, unknown>) => [u.id as string, u.display_name as string || "用户"])
      );
      for (const msg of formattedMessages) {
        if (msg.senderType === "user" && msg.senderId) {
          msg.senderName = userNameMap.get(msg.senderId as string) || "用户";
        }
      }
    }
  }

  formattedMessages.reverse();

  return NextResponse.json({
    messages: formattedMessages,
    hasMore: hasMore || false,
  });
}
