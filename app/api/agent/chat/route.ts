// ============================================================
// Agent 聊天 API —— 消息路由与 Agent 回复
// 利用 AgentRegistry 单例管理 WebSocket 持久连接
// 避免每次请求都创建/销毁适配器
// 集成记忆系统：检索上下文 + 存储对话摘要
// 支持 API Key 认证（Admin 代理模式）+ 自动创建 1v1 对话
// ============================================================

import { decrypt } from "@/lib/crypto/encrypt";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { agentRegistry } from "@/lib/connector/registry";
import { OpenClawAdapter } from "@/lib/connector/adapters/openclaw.adapter";
import { OpenAIAdapter } from "@/lib/connector/adapters/openai.adapter";
import { OpenAICompatibleAdapter } from "@/lib/connector/adapters/openai-compatible.adapter";
import { getProvider } from "@/lib/connector/providers";
import { promptGuard } from "@/lib/security/prompt-guard";
import { permissionManager, PERMISSIONS } from "@/lib/security/permission";
import { quotaManager } from "@/lib/security/quota";
import { memoryContextBuilder } from "@/lib/memory/context-builder";
import { memoryManager } from "@/lib/memory/memory-manager";
import { scoreMessageRelevance } from "@/lib/memory/relevance-scorer";
import { detectRememberCommand, extractUserPreferences } from "@/lib/memory/preference-extractor";
import { moderateContent, getSensitiveWords, shouldBlockContent } from "@/lib/moderation/content-filter";
import { sanitizeWsUrl, sanitizeUrl } from "@/lib/security/input-sanitizer";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import type { AgentRow, SessionAgentRow } from "@/lib/connector/types";
import type { Json } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { validate } from "@/lib/validation/schemas";
import { z } from "zod";
import { notifyAgentReplied } from "@/lib/notification/send";
import { AgentLogger } from "@/lib/observability/logger";

const ChatRequestSchema = z.object({
  agentId: z.string().uuid("agentId 必须为有效 UUID"),
  groupId: z.string().uuid("groupId 必须为有效 UUID").optional(),
  content: z.string().min(1, "消息不能为空").max(5000, "消息不能超过 5000 字符"),
  userId: z.string().uuid().optional(),
  userName: z.string().max(100).optional(),
});

const log = createLogger("AgentChatAPI");

export async function POST(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let currentUserId: string;
  let currentSenderName = "用户";
  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  if (isApiKeyAuth) {
    supabase = createAdminClient();

    let parsedBody: z.infer<typeof ChatRequestSchema>;
    try {
      const raw = await request.json();
      const result = validate(ChatRequestSchema, raw);
      if (!result.success) return result.response;
      parsedBody = result.data;
    } catch {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    const { userId, userName } = parsedBody;

    if (!userId) {
      return NextResponse.json({ error: "API Key 模式需要 userId 参数" }, { status: 400 });
    }

    const { data: userExists } = await supabase
      .from("users")
      .select("id, display_name")
      .eq("id", userId)
      .single();
    if (!userExists) {
      return NextResponse.json({ error: "指定的用户不存在" }, { status: 400 });
    }

    currentUserId = userId;
    currentSenderName = userName || ((userExists as Record<string, unknown>).display_name as string) || "用户";

    return handleChat(request, supabase, currentUserId, currentSenderName, parsedBody, true);
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const rl = await enforceRateLimit(request, "chat", user.id);
  if (rl) return rl;

  let parsedBody: z.infer<typeof ChatRequestSchema>;
  try {
    const raw = await request.json();
    const result = validate(ChatRequestSchema, raw);
    if (!result.success) return result.response;
    parsedBody = result.data;
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  currentUserId = user.id;
  const { data: userProfile } = await supabase
    .from("users")
    .select("display_name")
    .eq("id", user.id)
    .single();
  currentSenderName = (userProfile as Record<string, unknown> | null)?.display_name as string || "用户";

  return handleChat(request, supabase, currentUserId, currentSenderName, parsedBody, false);
}

async function handleChat(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>,
  currentUserId: string,
  currentSenderName: string,
  body: z.infer<typeof ChatRequestSchema>,
  isApiKeyAuth: boolean
) {
  const { agentId, groupId, content } = body;

  if (!content) {
    return NextResponse.json({ error: "缺少 content 参数" }, { status: 400 });
  }

  if (!groupId && !agentId) {
    return NextResponse.json({ error: "缺少 groupId 或 agentId 参数" }, { status: 400 });
  }

  let effectiveGroupId: string = groupId || "";

  if (!effectiveGroupId && agentId) {
    const sessionResult = await getOrCreateSession(supabase, agentId, currentUserId);
    if ("error" in sessionResult) {
      return NextResponse.json({ error: sessionResult.error }, { status: sessionResult.status });
    }
    effectiveGroupId = sessionResult.groupId;
  }

  if (!isApiKeyAuth) {
    const { data: membership } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", effectiveGroupId!)
      .eq("user_id", currentUserId)
      .maybeSingle();
    if (!membership) {
      const { data: dmChat } = await supabase
        .from("direct_chats")
        .select("user1_id, user2_id")
        .eq("group_id", effectiveGroupId!)
        .single();
      if (!dmChat || ((dmChat as { user1_id: string; user2_id: string }).user1_id !== currentUserId && (dmChat as { user1_id: string; user2_id: string }).user2_id !== currentUserId)) {
        return NextResponse.json({ error: "您不是该群组成员" }, { status: 403 });
      }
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

  const { error: userMsgError } = await supabase
    .from("messages")
    .insert(insertData("messages", {
      group_id: effectiveGroupId,
      sender_type: "user",
      sender_id: currentUserId,
      content: effectiveContent,
      message_type: "text",
    }))
    .select("id")
    .single();

  if (userMsgError) {
    log.error("保存用户消息失败:", userMsgError);
  }

  let sessionAgents: (SessionAgentRow & { agent: AgentRow })[];
  const messagePersisted = !userMsgError;

  if (agentId && !groupId) {
    const { data: agentData } = await supabase
      .from("agents")
      .select("*")
      .eq("id", agentId)
      .single();
    if (!agentData) {
      return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });
    }
    sessionAgents = [{
      id: "",
      group_id: effectiveGroupId!,
      agent_id: agentId,
      added_by: currentUserId,
      added_at: new Date().toISOString(),
      agent: agentData as AgentRow,
    }];
  } else {
    const { data: saData } = await supabase
      .from("session_agents")
      .select("*, agent:agents(*)")
      .eq("group_id", effectiveGroupId!);
    if (!saData || saData.length === 0) {
      return NextResponse.json({ replies: [], groupId: effectiveGroupId, message: "群聊中无智能体" });
    }
    sessionAgents = saData as (SessionAgentRow & { agent: AgentRow })[];
  }

  const mentionedAgentIds = extractMentions(content);
  const targetAgents = mentionedAgentIds.length > 0
    ? sessionAgents.filter((sa) => mentionedAgentIds.includes(sa.agent_id))
    : sessionAgents;

  const offlineAgents: string[] = [];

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

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const replies: { agentId: string; content: string }[] = [];

      for (const sa of targetAgents) {
        const agent = sa.agent;
        if (!agent) continue;

        if (agent.status === "offline") {
          offlineAgents.push(agent.id);
          continue;
        }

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

          if (adapter.status !== "online" && adapter.status !== "busy") {
            offlineAgents.push(agent.id);
            continue;
          }

          let memoryContext = "";
          try {
            const context = await memoryContextBuilder.buildContext({
              agentId: agent.id,
              userId: currentUserId,
              groupId: effectiveGroupId!,
              currentMessage: content,
            });
            memoryContext = memoryContextBuilder.formatContextAsPrompt(context);
          } catch (err) {
            log.error(`Agent ${agent.id} 记忆检索失败:`, err);
          }

          const traceId = AgentLogger.createTraceId();
          await AgentLogger.logInbound({
            agentId: agent.id,
            groupId: effectiveGroupId!,
            traceId,
            contentPreview: effectiveContent,
          });

          const reply = await adapter.sendMessage({
            id: crypto.randomUUID(),
            groupId: effectiveGroupId!,
            senderId: currentUserId,
            senderName: currentSenderName,
            content: effectiveContent,
            messageType: "text",
            timestamp: new Date().toISOString(),
            metadata: { ...(memoryContext ? { memoryContext } : {}), traceId },
          });

          const outputGuard = promptGuard.checkOutput(reply.content);
          const replyContent = outputGuard.isSafe ? reply.content : outputGuard.sanitizedContent;

          await quotaManager.consumeRequest(agent.id);

          const { error: insertError } = await supabase.from("messages").insert(insertData("messages", {
            group_id: effectiveGroupId,
            sender_type: "agent",
            agent_id: agent.id,
            content: replyContent,
            message_type: reply.messageType,
            metadata: (reply.metadata ?? {}) as Json,
          }));

          if (!insertError) {
            replies.push({ agentId: agent.id, content: reply.content });

            controller.enqueue(encoder.encode(
              `data: ${JSON.stringify({ type: "reply", agentId: agent.id, content: reply.content, messageType: reply.messageType })}\n\n`
            ));

            if (relevance.shouldStore && relevance.memoryType === "short_term") {
              memoryManager.storeConversationSummary(
                agent.id, effectiveGroupId!, currentUserId, content, reply.content
              ).catch(e => log.warn("对话摘要存储失败", { error: e instanceof Error ? e.message : String(e) }));
            }

            notifyAgentReplied(currentUserId, (agent as { name: string }).name, effectiveGroupId!).catch(() => {});
          }
        } catch (err) {
          log.error(`Agent ${agent.id} 回复失败:`, err);
        }
      }

      const donePayload: Record<string, unknown> = { type: "done", replies, groupId: effectiveGroupId, messagePersisted };
      if (offlineAgents.length > 0) {
        donePayload.warning = "Agent 当前离线，消息已保存，Agent 上线后会回复";
        donePayload.offlineAgents = offlineAgents;
      }
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(donePayload)}\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

async function getOrCreateSession(
  supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>,
  agentId: string,
  userId: string
): Promise<{ groupId: string } | { error: string; status: number }> {
  const { data: agentData } = await supabase
    .from("agents")
    .select("id, name, status")
    .eq("id", agentId)
    .single();
  if (!agentData) {
    return { error: "Agent 不存在", status: 404 };
  }

  const { data: existingSession } = await supabase
    .from("session_agents")
    .select("group_id")
    .eq("agent_id", agentId)
    .limit(50);

  if (existingSession && existingSession.length > 0) {
    const groupIds = existingSession.map((s: Record<string, unknown>) => s.group_id as string);
    const { data: memberships } = await supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", userId)
      .in("group_id", groupIds);

    if (memberships && memberships.length > 0) {
      return { groupId: (memberships[0] as Record<string, unknown>).group_id as string };
    }
  }

  const agentName = (agentData as Record<string, unknown>).name as string || "Agent";
  const { data: userData } = await supabase
    .from("users")
    .select("display_name")
    .eq("id", userId)
    .single();
  const userName = (userData as Record<string, unknown> | null)?.display_name as string || "用户";

  const { data: groupData, error: groupError } = await supabase
    .from("groups")
    .insert(insertData("groups", {
      name: `Chat: ${userName} & ${agentName}`,
      description: "",
      is_public: false,
      group_type: "dm",
      created_by: userId,
    }))
    .select("id")
    .single();

  if (groupError || !groupData) {
    log.error("创建对话群组失败:", groupError);
    return { error: "创建对话失败", status: 500 };
  }

  const newGroupId = (groupData as { id: string }).id;

  await supabase.from("group_members").insert(
    insertData("group_members", { group_id: newGroupId, user_id: userId, role: "member" })
  );

  await supabase.from("session_agents").insert(
    insertData("session_agents", { group_id: newGroupId, agent_id: agentId, added_by: userId })
  );

  return { groupId: newGroupId };
}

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

  if (agent.agent_type === "openai-compatible") {
    const providerId = (config.provider as string) || "";
    const providerDef = getProvider(providerId);

    const baseUrl = (config.baseUrl as string) || providerDef?.defaultBaseUrl || "";
    const model = (config.model as string) || providerDef?.defaultModel || "gpt-4o";
    const apiKey = decrypt((config.apiKey as string) || "")
      || (providerDef?.envApiKey ? process.env[providerDef.envApiKey] : "")
      || process.env.OPENAI_API_KEY
      || "";

    if (!baseUrl || !apiKey) return null;

    return new OpenAICompatibleAdapter({
      baseUrl,
      apiKey,
      model,
      agentId: agent.id,
      systemPrompt: (config.systemPrompt as string) || undefined,
      maxTokens: (config.maxTokens as number) || undefined,
      temperature: (config.temperature as number) || undefined,
    });
  }

  return null;
}

function extractMentions(content: string): string[] {
  const regex = /@agent:([a-f0-9-]+)/g;
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    matches.push(match[1]);
  }
  return matches;
}
