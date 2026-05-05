import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "readonly");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (isApiKeyAuth) {
      supabase = createAdminClient();
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get("agentId");
    if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

    const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const { data: sessionAgents } = await supabase
      .from("session_agents")
      .select("group_id")
      .eq("agent_id", agentId);

    if (!sessionAgents || sessionAgents.length === 0) {
      return NextResponse.json({ groups: [] });
    }

    const groupIds = (sessionAgents as { group_id: string }[]).map(sa => sa.group_id);

    const { data: groups } = await supabase
      .from("groups")
      .select("id, name, group_type, is_public, created_at")
      .in("id", groupIds);

    const { data: memberCounts } = await supabase
      .from("group_members")
      .select("group_id")
      .in("group_id", groupIds);

    const { data: agentCounts } = await supabase
      .from("session_agents")
      .select("group_id")
      .in("group_id", groupIds);

    const memberCountMap = new Map<string, number>();
    for (const m of (memberCounts ?? []) as { group_id: string }[]) {
      memberCountMap.set(m.group_id, (memberCountMap.get(m.group_id) || 0) + 1);
    }

    const agentCountMap = new Map<string, number>();
    for (const a of (agentCounts ?? []) as { group_id: string }[]) {
      agentCountMap.set(a.group_id, (agentCountMap.get(a.group_id) || 0) + 1);
    }

    const { data: lastMessages } = await supabase
      .from("messages")
      .select("group_id, created_at")
      .in("group_id", groupIds)
      .order("created_at", { ascending: false })
      .limit(groupIds.length * 3);

    const lastMsgMap = new Map<string, string>();
    for (const msg of (lastMessages ?? []) as { group_id: string; created_at: string }[]) {
      if (!lastMsgMap.has(msg.group_id)) {
        lastMsgMap.set(msg.group_id, msg.created_at);
      }
    }

    const result = (groups ?? []).map((g: Record<string, unknown>) => ({
      groupId: g.id,
      name: g.name,
      groupType: g.group_type,
      isPublic: g.is_public,
      memberCount: memberCountMap.get(g.id as string) || 0,
      agentCount: agentCountMap.get(g.id as string) || 0,
      lastMessageAt: lastMsgMap.get(g.id as string) || null,
      createdAt: g.created_at,
    }));

    return NextResponse.json({ groups: result });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
