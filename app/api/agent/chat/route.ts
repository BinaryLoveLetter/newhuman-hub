import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { OpenClawAdapter } from "@/lib/connector/adapters/openclaw.adapter";
import { OpenAIAdapter } from "@/lib/connector/adapters/openai.adapter";
import type { AgentRow, SessionAgentRow } from "@/lib/connector/types";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const body = await request.json();
  const { groupId, content, senderId, senderName } = body;

  if (!groupId || !content) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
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
      const adapter = createAdapter(agent);
      if (!adapter) continue;

      await adapter.connect();

      const reply = await adapter.sendMessage({
        id: crypto.randomUUID(),
        groupId,
        senderId,
        senderName,
        content,
        messageType: "text",
        timestamp: new Date().toISOString(),
      });

      await adapter.disconnect();

      const { error: insertError } = await supabase.from("messages").insert({
        group_id: groupId,
        sender_type: "agent",
        agent_id: agent.id,
        content: reply.content,
        message_type: reply.messageType,
        metadata: reply.metadata ?? {},
      } as never);

      if (!insertError) {
        replies.push({ agentId: agent.id, content: reply.content });
      }
    } catch (err) {
      console.error(`Agent ${agent.id} 回复失败:`, err);
    }
  }

  return NextResponse.json({ replies });
}

function createAdapter(agent: AgentRow) {
  const config = agent.config as Record<string, unknown>;

  if (agent.agent_type === "openclaw") {
    const gatewayUrl = (config.gatewayUrl as string) || process.env.OPENCLAW_GATEWAY_URL || "";
    const gatewayToken = (config.gatewayToken as string) || process.env.OPENCLAW_GATEWAY_TOKEN || "";
    const agentName = (config.agentName as string) || agent.name;

    if (!gatewayUrl) return null;

    return new OpenClawAdapter({
      gatewayUrl,
      gatewayToken,
      agentName,
    });
  }

  if (agent.agent_type === "openai") {
    const assistantId = (config.assistantId as string) || "";
    const apiKey = (config.apiKey as string) || process.env.OPENAI_API_KEY || "";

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

function extractMentions(content: string): string[] {
  const regex = /@agent:([a-f0-9-]+)/g;
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    matches.push(match[1]);
  }
  return matches;
}
