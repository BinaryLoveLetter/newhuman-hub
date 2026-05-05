import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertData } from "@/lib/supabase/typed-client";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (!isApiKeyAuth) {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
    } else {
      supabase = createAdminClient();
    }

    const { groupId } = await params;

    let body: { agentId?: string };
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    if (!body.agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

    const { data: group } = await supabase.from("groups").select("id").eq("id", groupId).single();
    if (!group) return NextResponse.json({ error: "群组不存在" }, { status: 404 });

    const { data: agent } = await supabase.from("agents").select("id").eq("id", body.agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const { data: existing } = await supabase
      .from("session_agents")
      .select("id")
      .eq("group_id", groupId)
      .eq("agent_id", body.agentId)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ message: "Agent 已在群组中", alreadyMember: true });
    }

    const { error } = await supabase.from("session_agents").insert(
      insertData("session_agents", {
        group_id: groupId,
        agent_id: body.agentId,
        added_by: null,
      })
    );

    if (error) return NextResponse.json({ error: "加入群组失败" }, { status: 500 });
    return NextResponse.json({ message: "Agent 已加入群组", alreadyMember: false });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (!isApiKeyAuth) {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
    } else {
      supabase = createAdminClient();
    }

    const { groupId } = await params;
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get("agentId");
    if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

    const { data: existing } = await supabase
      .from("session_agents")
      .select("id")
      .eq("group_id", groupId)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ message: "Agent 不在此群组中", wasMember: false });
    }

    const { error } = await supabase
      .from("session_agents")
      .delete()
      .eq("group_id", groupId)
      .eq("agent_id", agentId);

    if (error) return NextResponse.json({ error: "移出群组失败" }, { status: 500 });
    return NextResponse.json({ message: "Agent 已移出群组", wasMember: true });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
