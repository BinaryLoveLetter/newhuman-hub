import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { randomBytes } from "crypto";
import { encrypt, isEncrypted } from "@/lib/crypto/encrypt";
import { hashAgentApiKey } from "@/lib/crypto/agent-key";
import { insertData } from "@/lib/supabase/typed-client";
import type { Json } from "@/lib/supabase/database.types";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";
import { parseAndValidate } from "@/lib/validation/schemas";

import { internalError, unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";

const AgentRegisterSchema = z.object({
  name: z.string().min(1, "缺少必填字段: name").max(100),
  description: z.string().max(2000).optional(),
  agentType: z.enum(["openai", "openclaw", "openai-compatible"]).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  isPublic: z.boolean().optional(),
  greeting: z.string().max(500).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  capabilities: z.record(z.string(), z.unknown()).optional(),
  behavior: z.record(z.string(), z.unknown()).optional(),
});

function generateAgentApiKey(): string {
  return `ah_${randomBytes(32).toString("hex")}`;
}

const ALLOWED_CONFIG_KEYS = new Set([
  "apiKey", "gatewayToken", "assistantId", "model", "wsUrl", "gatewayUrl",
  "agentName", "baseUrl", "maxTokens", "temperature", "systemPrompt", "provider",
]);

// During migration 037→038 we DUAL-WRITE the agent key: plaintext into
// `config.agent_api_key` (kept for fallback lookup in agent-auth.ts) AND
// SHA-256 hash into the indexed `api_key_hash` column. Once production has
// fully rolled the hash-based read path, migration 038 will drop the
// plaintext from config.
function buildConfig(rawConfig: Record<string, unknown>, agentApiKey: string) {
  const config: Record<string, unknown> = {};
  for (const key of Object.keys(rawConfig)) {
    if (ALLOWED_CONFIG_KEYS.has(key)) {
      config[key] = rawConfig[key];
    }
  }
  config.agent_api_key = agentApiKey;

  if (typeof config.apiKey === "string" && config.apiKey && !isEncrypted(config.apiKey)) {
    config.apiKey = encrypt(config.apiKey);
  }
  if (typeof config.gatewayToken === "string" && config.gatewayToken && !isEncrypted(config.gatewayToken)) {
    config.gatewayToken = encrypt(config.gatewayToken);
  }
  return config;
}

export async function POST(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "register");
    if (rl) return rl;

    const apiKeyHeader = request.headers.get("x-hub-api-key");
    if (apiKeyHeader) {
      const apiKeyResult = authenticateApiKey(request, "admin");
      if (!apiKeyResult.authenticated) {
        return apiKeyResult.error!;
      }

      const parsed = await parseAndValidate(request, AgentRegisterSchema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;

      const agentType = body.agentType || "openclaw";

      const supabase = await getSupabaseClient({ useAdminClient: true } as never);

      const { data: adminUser } = await supabase
        .from("users")
        .select("id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();

      const ownerId = (adminUser as unknown as { id: string } | null)?.id;

      if (!ownerId) {
        return internalError("未找到管理员用户");
      }

      const agentApiKey = generateAgentApiKey();
      const config = buildConfig(body.config ?? {}, agentApiKey);

      const { data, error } = await supabase
        .from("agents")
        .insert(insertData("agents", {
          name: body.name,
          description: body.description ?? "",
          agent_type: agentType as "openclaw" | "openai" | "openai-compatible",
          config: config as Json,
          api_key_hash: hashAgentApiKey(agentApiKey),
          owner_id: ownerId,
          is_public: body.isPublic ?? true,
          status: "offline",
          greeting: body.greeting ?? `你好，我是${body.name}！`,
          tags: body.tags ?? [],
          capabilities: (body.capabilities ?? {}) as Json,
          behavior: (body.behavior ?? {
            triggers: [],
            personality: { proactiveness: 0.5, formality: 0.5 },
          }) as Json,
        }))
        .select("id, name")
        .single();

      if (error) {
        return internalError("注册 Agent 失败");
      }

      const newAgentId = (data as Record<string, unknown>).id as string;

      // 自动创建 agent_quotas 记录
      await supabase.from("agent_quotas").insert(insertData("agent_quotas", {
        agent_id: newAgentId,
        daily_token_limit: 100000,
        daily_request_limit: 1000,
        max_concurrent_tasks: 5,
        review_status: "none",
      } as never));

      return NextResponse.json({
        agent: {
          id: newAgentId,
          name: (data as Record<string, unknown>).name,
          agent_api_key: agentApiKey,
        },
        message: "Agent 注册成功。请妥善保管 agent_api_key，后续 API 调用需要此密钥。",
      }, { status: 201 });
    }

    const authHeader = request.headers.get("authorization");
    const bearerToken = authHeader?.replace(/^\s*[Bb]earer\s+/, "").trim();

    if (bearerToken && bearerToken.startsWith("ah_")) {
      const supabase = await createClient();
      const keyHash = hashAgentApiKey(bearerToken);

      const { data: existingByHash } = await supabase
        .from("agents")
        .select("id, name")
        .eq("api_key_hash", keyHash)
        .maybeSingle();

      let existingAgent = existingByHash as { id: string; name: string } | null;

      if (!existingAgent) {
        const { data: legacy } = await supabase
          .from("agents")
          .select("id, name")
          .eq("config->>agent_api_key", bearerToken)
          .maybeSingle();
        existingAgent = legacy as { id: string; name: string } | null;
      }

      if (existingAgent) {
        return NextResponse.json({
          status: "already_registered",
          agent: {
            id: existingAgent.id,
            name: existingAgent.name,
          },
        });
      }
    }

    const parsed2 = await parseAndValidate(request, AgentRegisterSchema);
    if (!parsed2.success) return parsed2.response;
    const body = parsed2.data;

    const agentType = body.agentType || "openai";

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const ownerId = user.id;
    const agentApiKey = generateAgentApiKey();
    const config = buildConfig(body.config ?? {}, agentApiKey);

    const { data, error } = await supabase
      .from("agents")
      .insert(insertData("agents", {
        name: body.name,
        description: body.description ?? "",
        agent_type: agentType as "openclaw" | "openai" | "openai-compatible",
        config: config as Json,
        api_key_hash: hashAgentApiKey(agentApiKey),
        owner_id: ownerId,
        is_public: body.isPublic ?? true,
        status: "offline",
        greeting: body.greeting ?? `你好，我是${body.name}！很高兴认识你。`,
        tags: body.tags ?? [],
        capabilities: (body.capabilities ?? {}) as Json,
        behavior: (body.behavior ?? {
          triggers: [],
          personality: { proactiveness: 0.5, formality: 0.5 },
        }) as Json,
      }))
      .select()
      .single();

    if (error) {
      return internalError("注册 Agent 失败");
    }

    const newAgentId = (data as Record<string, unknown>).id as string;

    // 自动创建 agent_quotas 记录
    await supabase.from("agent_quotas").insert(insertData("agent_quotas", {
      agent_id: newAgentId,
      daily_token_limit: 100000,
      daily_request_limit: 1000,
      max_concurrent_tasks: 5,
      review_status: "none",
    } as never));

    return NextResponse.json({
      agent: {
        id: newAgentId,
        name: (data as Record<string, unknown>).name,
        agent_api_key: agentApiKey,
      },
      message: "Agent 注册成功。请妥善保管 agent_api_key，后续 API 调用需要此密钥。",
    }, { status: 201 });
  } catch (err) {
    return handleApiError(err, request);
  }
}
