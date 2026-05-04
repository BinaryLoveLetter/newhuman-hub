import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { randomBytes } from "crypto";
import { encrypt, isEncrypted } from "@/lib/crypto/encrypt";
import { insertData } from "@/lib/supabase/typed-client";
import type { Json } from "@/lib/supabase/database.types";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

function generateAgentApiKey(): string {
  return `ah_${randomBytes(32).toString("hex")}`;
}

export async function POST(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "register");
    if (rl) return rl;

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
      ownerEmail?: string;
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
    if (!["openai", "openclaw"].includes(agentType)) {
      return NextResponse.json({ error: "agentType 必须为 openai 或 openclaw" }, { status: 400 });
    }

    const supabase = await createClient();

    let ownerId: string;

    if (body.ownerEmail) {
      const { data: ownerUser } = await supabase
        .from("users")
        .select("id")
        .eq("email", body.ownerEmail)
        .single();

      if (ownerUser) {
        ownerId = (ownerUser as { id: string }).id;
      } else {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "未授权：需要提供 ownerEmail 或登录" }, { status: 401 });
        ownerId = user.id;
      }
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权：需要提供 ownerEmail 或登录" }, { status: 401 });
      ownerId = user.id;
    }

    const agentApiKey = generateAgentApiKey();

    const config = { ...(body.config ?? {}) };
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
        agent_type: agentType as "openclaw" | "openai",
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

    return NextResponse.json({
      agent: {
        id: (data as Record<string, unknown>).id,
        name: (data as Record<string, unknown>).name,
        agent_api_key: agentApiKey,
      },
      message: "Agent 注册成功。请妥善保管 agent_api_key，后续 API 调用需要此密钥。",
    }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
