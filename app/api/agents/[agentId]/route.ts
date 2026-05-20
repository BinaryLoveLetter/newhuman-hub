import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { AgentRow, AgentStatsRow } from "@/lib/connector/types";
import type { TablesUpdate, TablesRow } from "@/lib/supabase/database.types";
import { updateData } from "@/lib/supabase/typed-client";
import { maskKey } from "@/lib/crypto/encrypt";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";
import { parseAndValidate } from "@/lib/validation/schemas";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

import { badRequest, forbidden, internalError, notFound, unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";

const AgentPatchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(2000).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  greeting: z.string().max(500).optional(),
  capabilities: z.record(z.string(), z.unknown()).optional(),
  is_public: z.boolean().optional(),
  avatar_url: z.string().url().nullable().optional(),
});

// agent_api_key is returned exactly once at register time and never again —
// even the owner doesn't get it back. Keep it masked in every response.
const OWNER_VISIBLE_CONFIG_KEYS = ["apiKey", "gatewayToken", "wsUrl"];
const ALWAYS_MASKED_CONFIG_KEYS = ["agent_api_key"];

function maskSensitiveConfig(
  config: Record<string, unknown>,
  isFullAccess: boolean
): Record<string, unknown> {
  const safeConfig = { ...config };
  for (const key of OWNER_VISIBLE_CONFIG_KEYS) {
    if (typeof safeConfig[key] === "string") {
      safeConfig[key] = isFullAccess ? safeConfig[key] : maskKey(safeConfig[key] as string);
    }
  }
  for (const key of ALWAYS_MASKED_CONFIG_KEYS) {
    if (typeof safeConfig[key] === "string") {
      safeConfig[key] = maskKey(safeConfig[key] as string);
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
        return notFound("Agent 不存在");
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
      return notFound("Agent 不存在");
    }

    const agent = agentData as unknown as AgentRow;

    if (!agent.is_public && agent.owner_id !== user.id) {
      return forbidden("无权查看此 Agent");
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
      return unauthorized();
    }

    const rl = await enforceRateLimit(request, "agent_update", user.id);
    if (rl) return rl;

    const { data: agentData } = await supabase
      .from("agents")
      .select("owner_id")
      .eq("id", agentId)
      .single();

    const agent = agentData as unknown as { owner_id: string } | null;

    if (!agent || agent.owner_id !== user.id) {
      return forbidden("无权修改此 Agent");
    }

    const parsed = await parseAndValidate(request, AgentPatchSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    const updates: TablesUpdate<"agents"> = {};

    if (body.name !== undefined) updates.name = body.name;
    if (body.description !== undefined) updates.description = body.description;
    if (body.tags !== undefined) updates.tags = body.tags;
    if (body.greeting !== undefined) updates.greeting = body.greeting;
    if (body.capabilities !== undefined) updates.capabilities = body.capabilities as import("@/lib/supabase/database.types").Json;
    if (body.is_public !== undefined) updates.is_public = body.is_public;
    if (body.avatar_url !== undefined) updates.avatar_url = body.avatar_url;

    if (Object.keys(updates).length === 0) {
      return badRequest("没有需要更新的字段");
    }

    const { data: updated, error: updateError } = await supabase
      .from("agents")
      .update(updateData("agents", updates))
      .eq("id", agentId)
      .select()
      .single();

    if (updateError) {
      return internalError("更新失败");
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
  } catch (err) {
    return handleApiError(err, request);
  }
}
