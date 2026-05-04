import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData, updateData } from "@/lib/supabase/typed-client";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get("agentId");

    if (agentId) {
      const { data } = await supabase.from("agent_push_config").select("id, user_id, agent_id, push_types, enabled, created_at, updated_at").eq("user_id", user.id).eq("agent_id", agentId).maybeSingle();
      return NextResponse.json({ config: data });
    }

    const { data } = await supabase.from("agent_push_config").select("id, user_id, agent_id, push_types, enabled, created_at, updated_at").eq("user_id", user.id);
    return NextResponse.json({ configs: data ?? [] });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { agentId, enabled, pushTypes } = body as { agentId?: string; enabled?: boolean; pushTypes?: string[] };
    if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

    const { data: existing } = await supabase
      .from("agent_push_config")
      .select("id")
      .eq("user_id", user.id)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (existing) {
      const updates: Record<string, unknown> = {};
      if (enabled !== undefined) updates.enabled = enabled;
      if (pushTypes) updates.push_types = pushTypes;
      const { error } = await supabase
        .from("agent_push_config")
        .update(updateData("agent_push_config", updates as Record<string, never>))
        .eq("id", (existing as { id: string }).id);
      if (error) return NextResponse.json({ error: "更新失败" }, { status: 500 });
      return NextResponse.json({ message: "已更新" });
    }

    const { error } = await supabase.from("agent_push_config").insert(insertData("agent_push_config", {
      user_id: user.id,
      agent_id: agentId,
      enabled: enabled ?? true,
      push_types: pushTypes ?? ["reminder", "recommendation", "daily_report"],
    }));

    if (error) return NextResponse.json({ error: "创建失败" }, { status: 500 });
    return NextResponse.json({ message: "已创建" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
