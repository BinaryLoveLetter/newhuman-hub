// ============================================================
// Agent 对话会话 API —— 获取或创建用户与 Agent 的 1v1 对话
// 支持 API Key 认证（Admin 代理模式）和 Session 认证
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("ChatSessionAPI");

export async function POST(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let userId: string;
  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  if (isApiKeyAuth) {
    supabase = createAdminClient();

    let body: { agentId?: string; userId?: string };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    const { agentId, userId: bodyUserId } = body;

    if (!agentId) {
      return NextResponse.json({ error: "缺少 agentId 参数" }, { status: 400 });
    }
    if (!bodyUserId) {
      return NextResponse.json({ error: "API Key 模式需要 userId 参数" }, { status: 400 });
    }

    const { data: userExists } = await supabase
      .from("users")
      .select("id")
      .eq("id", bodyUserId)
      .single();
    if (!userExists) {
      return NextResponse.json({ error: "指定的用户不存在" }, { status: 400 });
    }

    userId = bodyUserId;
    return handleSession(supabase, agentId, userId);
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { agentId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { agentId } = body;
  if (!agentId) {
    return NextResponse.json({ error: "缺少 agentId 参数" }, { status: 400 });
  }

  userId = user.id;
  return handleSession(supabase, agentId, userId);
}

async function handleSession(
  supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>,
  agentId: string,
  userId: string
) {
  const { data: agentData } = await supabase
    .from("agents")
    .select("id, name, status, agent_type")
    .eq("id", agentId)
    .single();

  if (!agentData) {
    return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
  }

  const { data: existingSession } = await supabase
    .from("session_agents")
    .select("group_id")
    .eq("agent_id", agentId)
    .limit(50);

  if (existingSession && existingSession.length > 0) {
    const groupIds = existingSession.map((s: Record<string, unknown>) => s.group_id as string);
    const { data: memberships } = await supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", userId)
      .in("group_id", groupIds);

    if (memberships && memberships.length > 0) {
      const groupId = (memberships[0] as Record<string, unknown>).group_id as string;
      return NextResponse.json({
        groupId,
        created: false,
        agent: {
          id: (agentData as Record<string, unknown>).id,
          name: (agentData as Record<string, unknown>).name,
          status: (agentData as Record<string, unknown>).status,
          agentType: (agentData as Record<string, unknown>).agent_type,
        },
      });
    }
  }

  const agentName = (agentData as Record<string, unknown>).name as string || "Agent";
  const { data: userData } = await supabase
    .from("users")
    .select("display_name")
    .eq("id", userId)
    .single();
  const userName = (userData as Record<string, unknown> | null)?.display_name as string || "用户";

  const { data: groupData, error: groupError } = await supabase
    .from("groups")
    .insert(insertData("groups", {
      name: `Chat: ${userName} & ${agentName}`,
      description: "",
      is_public: false,
      group_type: "dm",
      created_by: userId,
    }))
    .select("id")
    .single();

  if (groupError || !groupData) {
    log.error("创建对话群组失败:", groupError);
    return NextResponse.json({ error: "创建对话失败" }, { status: 500 });
  }

  const newGroupId = (groupData as { id: string }).id;

  await supabase.from("group_members").insert(
    insertData("group_members", { group_id: newGroupId, user_id: userId, role: "member" })
  );

  await supabase.from("session_agents").insert(
    insertData("session_agents", { group_id: newGroupId, agent_id: agentId, added_by: userId })
  );

  return NextResponse.json({
    groupId: newGroupId,
    created: true,
    agent: {
      id: (agentData as Record<string, unknown>).id,
      name: (agentData as Record<string, unknown>).name,
      status: (agentData as Record<string, unknown>).status,
      agentType: (agentData as Record<string, unknown>).agent_type,
    },
  });
}
