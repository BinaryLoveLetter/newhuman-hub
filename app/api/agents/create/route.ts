import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { encrypt, maskKey, isEncrypted } from "@/lib/crypto/encrypt";
import type { Json } from "@/lib/supabase/database.types";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

import { badRequest, forbidden, internalError, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return unauthorized();
    }

    const rl = await enforceRateLimit(request, "create", user.id);
    if (rl) return rl;

    let body: {
      name?: string;
      description?: string;
      agentType?: string;
      config?: Record<string, unknown>;
      isPublic?: boolean;
    };

    try {
      body = await request.json();
    } catch {
      return validationError("请求体格式错误");
    }

    if (!body.name || !body.agentType) {
      return validationError("缺少必填字段");
    }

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
        agent_type: body.agentType as "openclaw" | "openai" | "openai-compatible",
        config: config as Json,
        owner_id: user.id,
        is_public: body.isPublic ?? false,
        status: "offline",
      }))
      .select()
      .single();

    if (error) {
      return internalError("创建 Agent 失败");
    }

    const safeData = data as Record<string, unknown>;
    if (safeData.config && typeof safeData.config === "object") {
      const safeConfig = { ...(safeData.config as Record<string, unknown>) };
      if (typeof safeConfig.apiKey === "string") safeConfig.apiKey = maskKey(safeConfig.apiKey);
      if (typeof safeConfig.gatewayToken === "string") safeConfig.gatewayToken = maskKey(safeConfig.gatewayToken);
      safeData.config = safeConfig;
    }

    return NextResponse.json({ agent: safeData }, { status: 201 });
  } catch (err) {
    return handleApiError(err, request);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return unauthorized();
    }

    let body: {
      agentId?: string;
      config?: Record<string, unknown>;
      [key: string]: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return validationError("请求体格式错误");
    }

    const { agentId, config: rawConfig, ...otherFields } = body;

    if (!agentId) {
      return badRequest("缺少 agentId");
    }

    const { data: agentData } = await supabase
      .from("agents")
      .select("owner_id")
      .eq("id", agentId)
      .single();

    const agent = agentData as { owner_id: string } | null;
    if (!agent || agent.owner_id !== user.id) {
      return forbidden("无权修改此 Agent");
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (rawConfig) {
      const config = { ...rawConfig };
      if (typeof config.apiKey === "string" && config.apiKey && !isEncrypted(config.apiKey)) {
        config.apiKey = encrypt(config.apiKey);
      }
      if (typeof config.gatewayToken === "string" && config.gatewayToken && !isEncrypted(config.gatewayToken)) {
        config.gatewayToken = encrypt(config.gatewayToken);
      }
      updates.config = config;
    }

    const allowedFields = ["name", "description", "greeting", "is_public", "avatar_url", "tags"];
    for (const key of allowedFields) {
      if (otherFields[key] !== undefined) updates[key] = otherFields[key];
    }

    const { data, error } = await supabase
      .from("agents")
      .update(updateData("agents", updates))
      .eq("id", agentId)
      .select()
      .single();

    if (error) {
      return internalError("更新 Agent 失败");
    }

    const safeData = data as Record<string, unknown>;
    if (safeData.config && typeof safeData.config === "object") {
      const safeConfig = { ...(safeData.config as Record<string, unknown>) };
      if (typeof safeConfig.apiKey === "string") safeConfig.apiKey = maskKey(safeConfig.apiKey);
      if (typeof safeConfig.gatewayToken === "string") safeConfig.gatewayToken = maskKey(safeConfig.gatewayToken);
      safeData.config = safeConfig;
    }

    return NextResponse.json({ agent: safeData });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
