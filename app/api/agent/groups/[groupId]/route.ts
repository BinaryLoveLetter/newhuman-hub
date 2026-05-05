import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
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

    const { groupId } = await params;

    const { data: group, error } = await supabase
      .from("groups")
      .select("id, name, description, group_type, is_public, created_at, created_by")
      .eq("id", groupId)
      .single();

    if (error || !group) return NextResponse.json({ error: "群组不存在" }, { status: 404 });

    const { data: members } = await supabase
      .from("group_members")
      .select("user_id, role, users(id, display_name, avatar_url)")
      .eq("group_id", groupId);

    const { data: agents } = await supabase
      .from("session_agents")
      .select("agent_id, agents(id, name, agent_type, status)")
      .eq("group_id", groupId);

    const typedMembers = (members ?? []).map((m: Record<string, unknown>) => {
      const u = (m.users as Record<string, unknown>) ?? {};
      return {
        userId: u.id,
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: m.role,
      };
    });

    const typedAgents = (agents ?? []).map((a: Record<string, unknown>) => {
      const ag = (a.agents as Record<string, unknown>) ?? {};
      return {
        agentId: ag.id,
        name: ag.name,
        agentType: ag.agent_type,
        status: ag.status,
      };
    });

    const typedGroup = group as Record<string, unknown>;
    return NextResponse.json({
      group: {
        id: typedGroup.id,
        name: typedGroup.name,
        description: typedGroup.description,
        groupType: typedGroup.group_type,
        isPublic: typedGroup.is_public,
        createdAt: typedGroup.created_at,
        createdBy: typedGroup.created_by,
      },
      members: typedMembers,
      agents: typedAgents,
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
