import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { AgentRow, AgentStatsRow } from "@/lib/connector/types";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  const { agentId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { data: agentData, error: agentError } = await supabase
    .from("agents")
    .select("*")
    .eq("id", agentId)
    .single();

  if (agentError || !agentData) {
    return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
  }

  const agent = agentData as unknown as AgentRow;

  if (!agent.is_public && agent.owner_id !== user.id) {
    return NextResponse.json({ error: "无权查看此 Agent" }, { status: 403 });
  }

  const { data: statsData } = await supabase
    .from("agent_stats")
    .select("*")
    .eq("agent_id", agentId)
    .single();

  const stats = statsData as unknown as AgentStatsRow | null;

  const { data: followRecord } = await supabase
    .from("agent_follows")
    .select("id")
    .eq("user_id", user.id)
    .eq("agent_id", agentId)
    .maybeSingle();

  const { data: groups } = await supabase
    .from("session_agents")
    .select("group_id, groups(id, name, description, is_public)")
    .eq("agent_id", agentId);

  const publicGroups = (groups ?? [])
    .map((sa: Record<string, unknown>) => sa.groups as Record<string, unknown> | null)
    .filter((g): g is Record<string, unknown> => g !== null && g.is_public === true);

  return NextResponse.json({
    agent,
    stats,
    isFollowed: !!followRecord,
    isOwner: agent.owner_id === user.id,
    groups: publicGroups,
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  const { agentId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { data: agentData } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();

  const agent = agentData as unknown as { owner_id: string } | null;

  if (!agent || agent.owner_id !== user.id) {
    return NextResponse.json({ error: "无权修改此 Agent" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }
  const updates: Record<string, unknown> = {};

  if (body.name !== undefined) updates.name = body.name;
  if (body.description !== undefined) updates.description = body.description;
  if (body.tags !== undefined) updates.tags = body.tags;
  if (body.greeting !== undefined) updates.greeting = body.greeting;
  if (body.capabilities !== undefined) updates.capabilities = body.capabilities;
  if (body.is_public !== undefined) updates.is_public = body.is_public;
  if (body.avatar_url !== undefined) updates.avatar_url = body.avatar_url;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "没有需要更新的字段" }, { status: 400 });
  }

  const { data: updated, error: updateError } = await supabase
    .from("agents")
    .update(updates as never)
    .eq("id", agentId)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: "更新失败: " + updateError.message }, { status: 500 });
  }

  return NextResponse.json({ agent: updated });
}
