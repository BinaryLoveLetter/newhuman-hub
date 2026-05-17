import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { randomBytes } from "crypto";
import { encrypt, isEncrypted } from "@/lib/crypto/encrypt";
import { insertData } from "@/lib/supabase/typed-client";
import type { Json } from "@/lib/supabase/database.types";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

function generateAgentApiKey(): string {
  return `ah_${randomBytes(32).toString("hex")}`;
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

      let body: {
        name?: string;
        description?: string;
        agentType?: string;
        config?: Record<string, unknown>;
        isPublic?: boolean;
        greeting?: string;
        tags?: string[];
        capabilities?: Record<string, unknown>;
        behavior?: Record<string, unknown>;
      };

      try {
        body = await request.json();
      } catch {
        return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "请求体格式错误" } }, { status: 400 });
      }

      if (!body.name) {
        return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "缺少必填字段: name" } }, { status: 400 });
      }

      const agentType = body.agentType || "openclaw";
      if (!["openai", "openclaw", "openai-compatible"].includes(agentType)) {
        return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "agentType 必须为 openai、openclaw 或 openai-compatible" } }, { status: 400 });
      }

      const supabase = await getSupabaseClient({ useAdminClient: true } as never);

      const { data: adminUser } = await supabase
        .from("users")
        .select("id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();

      const ownerId = (adminUser as unknown as { id: string } | null)?.id;

      if (!ownerId) {
        return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "未找到管理员用户" } }, { status: 500 });
      }

      const agentApiKey = generateAgentApiKey();

      const ALLOWED_CONFIG_KEYS = new Set([
        "apiKey", "gatewayToken", "assistantId", "model", "wsUrl", "gatewayUrl",
        "agentName", "baseUrl", "maxTokens", "temperature", "systemPrompt", "provider",
      ]);

      const rawConfig = body.config ?? {};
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

      const { data, error } = await supabase
        .from("agents")
        .insert(insertData("agents", {
          name: body.name,
          description: body.description ?? "",
          agent_type: agentType as "openclaw" | "openai" | "openai-compatible",
          config: config as Json,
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
        return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "注册 Agent 失败" } }, { status: 500 });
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
    const bearerToken = authHeader?.replace("Bearer ", "");

    if (bearerToken) {
      const supabase = await createClient();
      const { data: existingAgent } = await supabase
        .from("agents")
        .select("id, name, config")
        .eq("config->>agent_api_key", bearerToken)
        .single();

      if (existingAgent) {
        return NextResponse.json({
          status: "already_registered",
          agent: {
            id: (existingAgent as Record<string, unknown>).id,
            name: (existingAgent as Record<string, unknown>).name,
          },
        });
      }
    }

    let body: {
      name?: string;
      description?: string;
      agentType?: string;
      config?: Record<string, unknown>;
      isPublic?: boolean;
      greeting?: string;
      tags?: string[];
      capabilities?: Record<string, unknown>;
      behavior?: Record<string, unknown>;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    if (!body.name) {
      return NextResponse.json({ error: "缺少必填字段: name" }, { status: 400 });
    }

    const agentType = body.agentType || "openai";
    if (!["openai", "openclaw", "openai-compatible"].includes(agentType)) {
      return NextResponse.json({ error: "agentType 必须为 openai、openclaw 或 openai-compatible" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const ownerId = user.id;

    const agentApiKey = generateAgentApiKey();

    const ALLOWED_CONFIG_KEYS = new Set([
      "apiKey", "gatewayToken", "assistantId", "model", "wsUrl", "gatewayUrl",
      "agentName", "baseUrl", "maxTokens", "temperature", "systemPrompt", "provider",
    ]);

    const rawConfig = body.config ?? {};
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

    const { data, error } = await supabase
      .from("agents")
      .insert(insertData("agents", {
        name: body.name,
        description: body.description ?? "",
        agent_type: agentType as "openclaw" | "openai" | "openai-compatible",
        config: config as Json,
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
      return NextResponse.json({ error: "注册 Agent 失败" }, { status: 500 });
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
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
