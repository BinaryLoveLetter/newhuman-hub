import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { AgentRow, AgentStatsRow } from "@/lib/connector/types";
import type { TablesUpdate, TablesRow } from "@/lib/supabase/database.types";
import { updateData } from "@/lib/supabase/typed-client";
import { maskKey } from "@/lib/crypto/encrypt";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

const SENSITIVE_CONFIG_KEYS = ["apiKey", "gatewayToken", "agent_api_key", "wsUrl"];

function maskSensitiveConfig(
  config: Record<string, unknown>,
  isFullAccess: boolean
): Record<string, unknown> {
  const safeConfig = { ...config };
  for (const key of SENSITIVE_CONFIG_KEYS) {
    if (typeof safeConfig[key] === "string") {
      safeConfig[key] = isFullAccess ? safeConfig[key] : maskKey(safeConfig[key] as string);
    }
  }
  return safeConfig;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const { agentId } = await params;

    const apiKeyHeader = request.headers.get("x-hub-api-key");
    if (apiKeyHeader) {
      const apiKeyResult = authenticateApiKey(request, "readonly");
      if (!apiKeyResult.authenticated) {
        return apiKeyResult.error!;
      }

      const supabase = await getSupabaseClient({ useAdminClient: true } as never);

      const { data: agentData, error: agentError } = await supabase
        .from("agents")
        .select("id, owner_id, name, description, avatar_url, agent_type, config, behavior, status, is_public, tags, greeting, capabilities, created_at, updated_at")
        .eq("id", agentId)
        .single();

      if (agentError || !agentData) {
        return NextResponse.json({ error: { code: "NOT_FOUND", message: "Agent 不存在" } }, { status: 404 });
      }

      const agent = agentData as unknown as AgentRow;

      const { data: statsData } = await supabase
        .from("agent_stats")
        .select("agent_id, messages_count, tasks_completed, groups_joined, followers_count, last_active_at")
        .eq("agent_id", agentId)
        .single();

      const stats = statsData as unknown as AgentStatsRow | null;

      const { data: groups } = await supabase
        .from("session_agents")
        .select("group_id, groups(id, name, description, is_public)")
        .eq("agent_id", agentId);

      const publicGroups = (groups ?? [])
        .map((sa: TablesRow<"session_agents"> & { groups: TablesRow<"groups"> | null }) => sa.groups)
        .filter((g): g is TablesRow<"groups"> => g !== null);

      const safeAgent = { ...agent } as Record<string, unknown>;
      const isFullAccess = apiKeyResult.permission === "admin";
      if (safeAgent.config && typeof safeAgent.config === "object") {
        safeAgent.config = maskSensitiveConfig(safeAgent.config as Record<string, unknown>, isFullAccess);
      }

      return NextResponse.json({
        agent: safeAgent,
        stats,
        isFollowed: false,
        isOwner: false,
        groups: publicGroups,
      });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { data: agentData, error: agentError } = await supabase
      .from("agents")
      .select("id, owner_id, name, description, avatar_url, agent_type, config, behavior, status, is_public, tags, greeting, capabilities, created_at, updated_at")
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
      .select("agent_id, messages_count, tasks_completed, groups_joined, followers_count, last_active_at")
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
      .map((sa: TablesRow<"session_agents"> & { groups: TablesRow<"groups"> | null }) => sa.groups)
      .filter((g): g is TablesRow<"groups"> => g !== null && g.is_public === true);

    const safeAgent = { ...agent } as Record<string, unknown>;
    if (safeAgent.config && typeof safeAgent.config === "object") {
      safeAgent.config = maskSensitiveConfig(safeAgent.config as Record<string, unknown>, agent.owner_id === user.id);
    }

    return NextResponse.json({
      agent: safeAgent,
      stats,
      isFollowed: !!followRecord,
      isOwner: agent.owner_id === user.id,
      groups: publicGroups,
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const { agentId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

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

    const updates: TablesUpdate<"agents"> = {};

    if (body.name !== undefined) updates.name = body.name as string;
    if (body.description !== undefined) updates.description = body.description as string;
    if (body.tags !== undefined) updates.tags = body.tags as string[];
    if (body.greeting !== undefined) updates.greeting = body.greeting as string;
    if (body.capabilities !== undefined) updates.capabilities = body.capabilities as import("@/lib/supabase/database.types").Json;
    if (body.is_public !== undefined) updates.is_public = body.is_public as boolean;
    if (body.avatar_url !== undefined) updates.avatar_url = body.avatar_url as string | null;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "没有需要更新的字段" }, { status: 400 });
    }

    const { data: updated, error: updateError } = await supabase
      .from("agents")
      .update(updateData("agents", updates))
      .eq("id", agentId)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json({ error: "更新失败" }, { status: 500 });
    }

    const safeUpdated = { ...updated as Record<string, unknown> };
    if (safeUpdated.config && typeof safeUpdated.config === "object") {
      const safeConfig = { ...(safeUpdated.config as Record<string, unknown>) };
      if (typeof safeConfig.apiKey === "string") safeConfig.apiKey = maskKey(safeConfig.apiKey);
      if (typeof safeConfig.gatewayToken === "string") safeConfig.gatewayToken = maskKey(safeConfig.gatewayToken);
      if (typeof safeConfig.agent_api_key === "string") safeConfig.agent_api_key = maskKey(safeConfig.agent_api_key);
      safeUpdated.config = safeConfig;
    }

    return NextResponse.json({ agent: safeUpdated });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
