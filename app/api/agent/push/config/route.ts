import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "readonly");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const url = new URL(request.url);
      const agentId = url.searchParams.get("agentId");
      if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

      const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
      if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

      const { data: configs } = await supabase
        .from("agent_push_config")
        .select("*")
        .eq("agent_id", agentId);

      return NextResponse.json({ configs: configs ?? [] });
    }

    supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
    userId = user.id;

    const { data: configs } = await supabase
      .from("agent_push_config")
      .select("*")
      .eq("user_id", userId);

    return NextResponse.json({ configs: configs ?? [] });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { agentId, targetUserId, enabled, pushTypes } = body as {
      agentId?: string; targetUserId?: string; enabled?: boolean; pushTypes?: string[];
    };
    if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
      if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
      userId = targetUserId || "";
      if (!userId) return NextResponse.json({ error: "API Key 模式需要 targetUserId" }, { status: 400 });
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
      userId = user.id;
    }

    const { data: existing } = await supabase
      .from("agent_push_config")
      .select("id")
      .eq("user_id", userId)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (existing) {
      const updateData: Record<string, unknown> = {};
      if (enabled !== undefined) updateData.enabled = enabled;
      if (pushTypes) updateData.push_types = pushTypes;

      const { error } = await supabase
        .from("agent_push_config")
        .update(updateData as never)
        .eq("id", (existing as { id: string }).id);

      if (error) return NextResponse.json({ error: "更新失败" }, { status: 500 });
    } else {
      const { error } = await supabase.from("agent_push_config").insert({
        user_id: userId,
        agent_id: agentId,
        enabled: enabled ?? true,
        push_types: pushTypes ?? ["reminder", "recommendation", "daily_report", "proactive_chat"],
      } as never);

      if (error) return NextResponse.json({ error: "创建失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "配置已更新" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
