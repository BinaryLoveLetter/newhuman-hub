// ============================================================
// Agent 聊天 API —— 消息路由与 Agent 回复
// 利用 AgentRegistry 单例管理 WebSocket 持久连接
// 避免每次请求都创建/销毁适配器
// 集成记忆系统：检索上下文 + 存储对话摘要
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
import { memoryContextBuilder } from "@/lib/memory/context-builder";
import { memoryManager } from "@/lib/memory/memory-manager";
import { scoreMessageRelevance } from "@/lib/memory/relevance-scorer";
import { detectRememberCommand, extractUserPreferences } from "@/lib/memory/preference-extractor";
import { moderateContent, getSensitiveWords, shouldBlockContent } from "@/lib/moderation/content-filter";
import { sanitizeWsUrl, sanitizeUrl } from "@/lib/security/input-sanitizer";
import type { AgentRow, SessionAgentRow } from "@/lib/connector/types";
import type { Json } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

const log = createLogger("AgentChatAPI");

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const rl = await enforceRateLimit(request, "chat", user.id);
  if (rl) return rl;

  let body: { groupId?: string; content?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { groupId, content } = body;

  if (!groupId || !content) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
  }

  const { data: membership } = await supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) {
    const { data: dmChat } = await supabase
      .from("direct_chats")
      .select("user1_id, user2_id")
      .eq("group_id", groupId)
      .single();
    if (!dmChat || ((dmChat as { user1_id: string; user2_id: string }).user1_id !== user.id && (dmChat as { user1_id: string; user2_id: string }).user2_id !== user.id)) {
      return NextResponse.json({ error: "您不是该群组成员" }, { status: 403 });
    }
  }

  const inputGuard = promptGuard.checkInput(content);
  if (!inputGuard.isSafe) {
    return NextResponse.json(
      { error: "输入内容包含潜在风险", reason: inputGuard.reason, riskLevel: inputGuard.riskLevel },
      { status: 400 }
    );
  }

  const sensitiveWords = await getSensitiveWords(async () => {
    const { data } = await supabase
      .from("sensitive_words")
      .select("word, category, severity, action, replacement");
    return (data ?? []) as Array<{ word: string; category: string; severity: string; action: string; replacement: string }>;
  });
  const moderationResult = moderateContent(content, sensitiveWords);
  if (shouldBlockContent(moderationResult)) {
    return NextResponse.json(
      { error: "消息包含禁止内容，无法发送", matchedWords: moderationResult.matchedWords },
      { status: 400 }
    );
  }
  const effectiveContent = moderationResult.action === "replace" ? moderationResult.filteredContent : content;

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

  const currentUserId = user.id;
  const currentSenderName = "用户";

  // 记忆指令检测："记住：xxx"
  const rememberContent = detectRememberCommand(content);
  if (rememberContent) {
    for (const sa of targetAgents) {
      const agent = sa.agent;
      if (!agent) continue;
      memoryManager.storeMemory({
        agentId: agent.id,
        userId: currentUserId,
        memoryType: "long_term",
        content: rememberContent,
        importance: 1.0,
        metadata: { source: "user_command" },
      }).catch(e => log.warn("记忆存储失败", { error: e instanceof Error ? e.message : String(e) }));
    }
  }

  // 消息价值评分 → 自动提取偏好
  const relevance = scoreMessageRelevance(content, "user");
  if (relevance.shouldStore && relevance.memoryType === "long_term") {
    const preferences = extractUserPreferences(content);
    for (const sa of targetAgents) {
      const agent = sa.agent;
      if (!agent) continue;
      for (const pref of preferences) {
        memoryManager.storeMemory({
          agentId: agent.id,
          userId: currentUserId,
          memoryType: "long_term",
          content: pref.content,
          importance: pref.confidence,
          metadata: { source: "extracted" },
        }).catch(e => log.warn("偏好存储失败", { error: e instanceof Error ? e.message : String(e) }));
      }
    }
  }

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

      // 记忆检索：构建增强上下文
      let memoryContext = "";
      try {
        const context = await memoryContextBuilder.buildContext({
          agentId: agent.id,
          userId: currentUserId,
          groupId,
          currentMessage: content,
        });
        memoryContext = memoryContextBuilder.formatContextAsPrompt(context);
      } catch (err) {
        log.error(`Agent ${agent.id} 记忆检索失败:`, err);
      }

      const reply = await adapter.sendMessage({
        id: crypto.randomUUID(),
        groupId,
        senderId: currentUserId,
        senderName: currentSenderName,
        content: effectiveContent,
        messageType: "text",
        timestamp: new Date().toISOString(),
        metadata: memoryContext ? { memoryContext } : undefined,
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

        // 异步存储对话记忆（不阻塞响应）
        if (relevance.shouldStore && relevance.memoryType === "short_term") {
          memoryManager.storeConversationSummary(
            agent.id, groupId, currentUserId, content, reply.content
          ).catch(e => log.warn("对话摘要存储失败", { error: e instanceof Error ? e.message : String(e) }));
        }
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
    const rawWsUrl = (config.wsUrl as string)
      || (config.gatewayUrl as string)
      || process.env.OPENCLAW_GATEWAY_URL
      || "";
    const wsUrl = sanitizeWsUrl(rawWsUrl) || sanitizeUrl(rawWsUrl);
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
