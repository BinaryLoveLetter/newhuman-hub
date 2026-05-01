// ============================================================
// Agent 聊天 API —— 消息路由与 Agent 回复
// 利用 AgentRegistry 单例管理 WebSocket 持久连接
// 避免每次请求都创建/销毁适配器
// ============================================================

import { decrypt } from "@/lib/crypto/encrypt";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { agentRegistry } from "@/lib/connector/registry";
import { OpenClawAdapter } from "@/lib/connector/adapters/openclaw.adapter";
import { OpenAIAdapter } from "@/lib/connector/adapters/openai.adapter";
import { promptGuard } from "@/lib/security/prompt-guard";
import { permissionManager, PERMISSIONS } from "@/lib/security/permission";
import { quotaManager } from "@/lib/security/quota";
import type { AgentRow, SessionAgentRow } from "@/lib/connector/types";
import type { TablesInsert, Json } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AgentChatAPI");

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { groupId?: string; content?: string; senderId?: string; senderName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { groupId, content, senderId, senderName } = body;

  if (!groupId || !content) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
  }

  const inputGuard = promptGuard.checkInput(content);
  if (!inputGuard.isSafe) {
    return NextResponse.json(
      { error: "输入内容包含潜在风险", reason: inputGuard.reason, riskLevel: inputGuard.riskLevel },
      { status: 400 }
    );
  }

  const { data: sessionAgents } = await supabase
    .from("session_agents")
    .select("*, agent:agents(*)")
    .eq("group_id", groupId);

  if (!sessionAgents || sessionAgents.length === 0) {
    return NextResponse.json({ message: "群聊中无智能体" });
  }

  const mentionedAgentIds = extractMentions(content);
  const targetAgents = mentionedAgentIds.length > 0
    ? (sessionAgents as (SessionAgentRow & { agent: AgentRow })[]).filter(
        (sa) => mentionedAgentIds.includes(sa.agent_id)
      )
    : (sessionAgents as (SessionAgentRow & { agent: AgentRow })[]);

  const replies: { agentId: string; content: string }[] = [];

  for (const sa of targetAgents) {
    const agent = sa.agent;
    if (!agent || agent.status === "offline") continue;

    try {
      const permCheck = await permissionManager.checkPermission(agent.id, PERMISSIONS.SEND_MESSAGE);
      if (!permCheck.allowed) continue;

      const quotaCheck = await quotaManager.checkRequestQuota(agent.id);
      if (!quotaCheck.allowed) continue;

      const adapter = await getOrCreateAdapter(agent);
      if (!adapter) continue;

      if (adapter.status === "offline") {
        await adapter.connect();
      }

      if (adapter.status !== "online" && adapter.status !== "busy") continue;

      const reply = await adapter.sendMessage({
        id: crypto.randomUUID(),
        groupId,
        senderId: senderId ?? user.id,
        senderName: senderName ?? "用户",
        content,
        messageType: "text",
        timestamp: new Date().toISOString(),
      });

      const outputGuard = promptGuard.checkOutput(reply.content);
      const replyContent = outputGuard.isSafe ? reply.content : outputGuard.sanitizedContent;

      await quotaManager.consumeRequest(agent.id);

      const { error: insertError } = await supabase.from("messages").insert(insertData("messages", {
        group_id: groupId,
        sender_type: "agent",
        agent_id: agent.id,
        content: replyContent,
        message_type: reply.messageType,
        metadata: (reply.metadata ?? {}) as Json,
      }));

      if (!insertError) {
        replies.push({ agentId: agent.id, content: reply.content });
      }
    } catch (err) {
      log.error(`Agent ${agent.id} 回复失败:`, err);
    }
  }

  return NextResponse.json({ replies });
}

/** 获取或创建适配器（优先从 Registry 单例获取，保持 WebSocket 长连接） */
async function getOrCreateAdapter(agent: AgentRow) {
  const existing = agentRegistry.getAdapter(agent.id);
  if (existing) return existing;

  const adapter = createAdapter(agent);
  if (!adapter) return null;

  try {
    await agentRegistry.register(adapter);
  } catch (err) {
    log.error(`注册 Agent ${agent.id} 到 Registry 失败:`, err);
    return adapter;
  }

  return adapter;
}

/** 根据数据库 Agent 记录创建对应适配器 */
function createAdapter(agent: AgentRow) {
  const config = agent.config;

  if (agent.agent_type === "openclaw") {
    const wsUrl = (config.wsUrl as string)
      || (config.gatewayUrl as string)
      || process.env.OPENCLAW_GATEWAY_URL
      || "";
    const gatewayToken = decrypt((config.gatewayToken as string) || "") || process.env.OPENCLAW_GATEWAY_TOKEN || "";
    const agentName = (config.agentName as string) || agent.name;

    if (!wsUrl) return null;

    return new OpenClawAdapter({
      wsUrl,
      gatewayToken,
      agentName,
    });
  }

  if (agent.agent_type === "openai") {
    const assistantId = (config.assistantId as string) || "";
    const apiKey = decrypt((config.apiKey as string) || "") || process.env.OPENAI_API_KEY || "";

    if (!assistantId || !apiKey) return null;

    return new OpenAIAdapter({
      apiKey,
      assistantId,
      agentId: agent.id,
      model: (config.model as string) || undefined,
    });
  }

  return null;
}

/** 从消息内容中提取 @提及的 Agent ID */
function extractMentions(content: string): string[] {
  const regex = /@agent:([a-f0-9-]+)/g;
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    matches.push(match[1]);
  }
  return matches;
}
