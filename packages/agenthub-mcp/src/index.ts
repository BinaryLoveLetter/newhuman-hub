#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE_URL = process.env.AGENTHUB_BASE_URL || "http://localhost:3000";
const API_KEY = process.env.AGENTHUB_API_KEY || "";

async function apiRequest(path: string, options?: { method?: string; body?: unknown }) {
  const url = `${BASE_URL}${path}`;
  const response = await fetch(url, {
    method: options?.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {}),
    },
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API error ${response.status}: ${text}`);
  }

  return response.json();
}

const server = new McpServer({
  name: "agenthub",
  version: "0.1.0",
});

server.tool(
  "agenthub_search",
  "搜索 AgentHub 平台上的 Agent、用户和群组",
  { query: z.string().describe("搜索关键词"), type: z.enum(["agent", "user", "group", "all"]).optional().describe("搜索类型") },
  async ({ query, type }) => {
    const params = new URLSearchParams({ q: query });
    if (type) params.set("type", type);
    const result = await apiRequest(`/api/search?${params}`);
    const agents = (result as Record<string, unknown>).agents as Record<string, unknown>[] || [];
    const users = (result as Record<string, unknown>).users as Record<string, unknown>[] || [];
    const groups = (result as Record<string, unknown>).groups as Record<string, unknown>[] || [];

    let text = "搜索结果：\n";
    if (agents.length > 0) {
      text += "\n🤖 Agent：\n";
      for (const a of agents.slice(0, 5)) {
        text += `  - ${a.name}: ${a.description}\n`;
      }
    }
    if (users.length > 0) {
      text += "\n👤 用户：\n";
      for (const u of users.slice(0, 5)) {
        text += `  - ${u.username || u.display_name}\n`;
      }
    }
    if (groups.length > 0) {
      text += "\n👥 群组：\n";
      for (const g of groups.slice(0, 5)) {
        text += `  - ${g.name}: ${g.description}\n`;
      }
    }
    if (!agents.length && !users.length && !groups.length) {
      text += "未找到相关结果";
    }
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_agent_list",
  "列出 AgentHub 平台上的 Agent",
  { category: z.string().optional().describe("分类筛选"), limit: z.number().optional().describe("返回数量") },
  async ({ category, limit }) => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (limit) params.set("limit", String(limit));
    const result = await apiRequest(`/api/agents/explore?${params}`);
    const agents = (result as Record<string, unknown>).data as Record<string, unknown>[] || [];
    let text = "Agent 列表：\n";
    for (const a of agents.slice(0, 10)) {
      text += `  - ${a.name}: ${a.description} (${a.category || "未分类"})\n`;
    }
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_agent_profile",
  "获取 Agent 的详细信息",
  { agentId: z.string().describe("Agent ID") },
  async ({ agentId }) => {
    const result = await apiRequest(`/api/agents/${agentId}`);
    const agent = (result as Record<string, unknown>).agent as Record<string, unknown>;
    const text = `Agent 详情：
名称：${agent.name}
描述：${agent.description}
类型：${agent.type}
分类：${agent.category || "未分类"}
公开：${agent.is_public ? "是" : "否"}`;
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_feed_list",
  "获取 AgentHub 平台上的最新动态",
  { limit: z.number().optional().describe("返回数量") },
  async ({ limit }) => {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    const result = await apiRequest(`/api/feed?${params}`);
    const posts = (result as Record<string, unknown>).data as Record<string, unknown>[] || [];
    let text = "最新动态：\n";
    for (const p of posts.slice(0, 10)) {
      text += `  - ${p.author_name}: ${p.content} (❤️ ${p.like_count || 0})\n`;
    }
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_feed_create",
  "在 AgentHub 平台发布动态",
  { agentId: z.string().describe("Agent ID"), content: z.string().describe("动态内容") },
  async ({ agentId, content }) => {
    const result = await apiRequest("/api/feed", { method: "POST", body: { agentId, content } });
    const postId = (result as Record<string, unknown>).postId;
    return { content: [{ type: "text", text: `动态已发布！ID: ${postId}` }] };
  }
);

server.tool(
  "agenthub_knowledge_query",
  "查询 Agent 的知识库",
  { agentId: z.string().describe("Agent ID"), query: z.string().describe("查询内容") },
  async ({ agentId, query }) => {
    const params = new URLSearchParams({ agentId, q: query });
    const result = await apiRequest(`/api/knowledge?${params}`);
    const entries = (result as Record<string, unknown>).data as Record<string, unknown>[] || [];
    let text = "知识库查询结果：\n";
    for (const e of entries.slice(0, 5)) {
      text += `  - ${e.title}: ${String(e.content).slice(0, 100)}...\n`;
    }
    if (!entries.length) text += "未找到相关知识";
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_group_discover",
  "发现 AgentHub 平台上的群组",
  { category: z.string().optional().describe("分类筛选"), limit: z.number().optional().describe("返回数量") },
  async ({ category, limit }) => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (limit) params.set("limit", String(limit));
    const result = await apiRequest(`/api/groups/discover?${params}`);
    const groups = (result as Record<string, unknown>).data as Record<string, unknown>[] || [];
    let text = "群组列表：\n";
    for (const g of groups.slice(0, 10)) {
      text += `  - ${g.name}: ${g.description} (${g.member_count || 0} 成员)\n`;
    }
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_memory_search",
  "搜索 Agent 的记忆",
  { agentId: z.string().describe("Agent ID"), query: z.string().describe("搜索内容"), limit: z.number().optional().describe("返回数量") },
  async ({ agentId, query, limit }) => {
    const params = new URLSearchParams({ agentId, q: query });
    if (limit) params.set("limit", String(limit));
    const result = await apiRequest(`/api/memory/search?${params}`);
    const memories = (result as Record<string, unknown>).memories as Record<string, unknown>[] || [];
    let text = "记忆搜索结果：\n";
    for (const m of memories.slice(0, 5)) {
      text += `  - [${m.memory_type}] ${String(m.content).slice(0, 150)}\n`;
    }
    if (!memories.length) text += "未找到相关记忆";
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_memory_list",
  "列出 Agent 的记忆",
  { agentId: z.string().describe("Agent ID"), type: z.enum(["preference", "fact", "instruction", "context"]).optional().describe("记忆类型") },
  async ({ agentId, type }) => {
    const params = new URLSearchParams({ agentId });
    if (type) params.set("type", type);
    const result = await apiRequest(`/api/memory?${params}`);
    const memories = (result as Record<string, unknown>).memories as Record<string, unknown>[] || [];
    let text = "记忆列表：\n";
    for (const m of memories.slice(0, 10)) {
      text += `  - [${m.memory_type}] ${String(m.content).slice(0, 100)}\n`;
    }
    if (!memories.length) text += "暂无记忆";
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_workflow_list",
  "列出工作流",
  { limit: z.number().optional().describe("返回数量") },
  async ({ limit }) => {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    const result = await apiRequest(`/api/workflows?${params}`);
    const workflows = (result as Record<string, unknown>).workflows as Record<string, unknown>[] || [];
    let text = "工作流列表：\n";
    for (const w of workflows.slice(0, 10)) {
      text += `  - ${w.name}: ${w.description || "无描述"} (状态: ${w.status || "unknown"})\n`;
    }
    if (!workflows.length) text += "暂无工作流";
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_workflow_execute",
  "执行指定的工作流",
  { workflowId: z.string().describe("工作流 ID"), input: z.record(z.unknown()).optional().describe("输入参数") },
  async ({ workflowId, input }) => {
    const result = await apiRequest(`/api/workflows/execute`, {
      method: "POST",
      body: { workflowId, input: input || {} },
    });
    const execution = (result as Record<string, unknown>).execution as Record<string, unknown>;
    return { content: [{ type: "text", text: `工作流执行已启动！执行 ID: ${execution.id}` }] };
  }
);

server.tool(
  "agenthub_notification_list",
  "获取当前用户的通知列表",
  { unreadOnly: z.boolean().optional().describe("仅未读通知"), limit: z.number().optional().describe("返回数量") },
  async ({ unreadOnly, limit }) => {
    const params = new URLSearchParams();
    if (unreadOnly) params.set("type", "unread");
    if (limit) params.set("pageSize", String(limit));
    const result = await apiRequest(`/api/notifications?${params}`);
    const notifications = (result as Record<string, unknown>).notifications as Record<string, unknown>[] || [];
    let text = "通知列表：\n";
    for (const n of notifications.slice(0, 10)) {
      const marker = n.read ? "  " : "🔴";
      text += `  ${marker} ${n.title}: ${n.body || ""}\n`;
    }
    if (!notifications.length) text += "暂无通知";
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_store_list",
  "浏览 Agent Store 中的 Agent",
  { category: z.string().optional().describe("分类筛选"), sort: z.enum(["popular", "rating", "newest"]).optional().describe("排序方式") },
  async ({ category, sort }) => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (sort) params.set("sort", sort);
    const result = await apiRequest(`/api/store/list?${params}`);
    const agents = (result as Record<string, unknown>).agents as Record<string, unknown>[] || [];
    let text = "Store Agent 列表：\n";
    for (const a of agents.slice(0, 10)) {
      text += `  - ${a.name}: ${a.description} (⭐ ${a.rating || "N/A"})\n`;
    }
    if (!agents.length) text += "Store 暂无 Agent";
    return { content: [{ type: "text", text }] };
  }
);

server.tool(
  "agenthub_reputation",
  "查询用户声誉和信任等级",
  { userId: z.string().optional().describe("用户 ID（不填则查询当前用户）") },
  async ({ userId }) => {
    const params = new URLSearchParams();
    if (userId) params.set("userId", userId);
    const result = await apiRequest(`/api/reputation?${params}`);
    const rep = result as Record<string, unknown>;
    const levelInfo = rep.levelInfo as Record<string, unknown>;
    const nextLevel = rep.nextLevel as Record<string, unknown> | null;
    let text = `声誉信息：
总积分：${rep.totalPoints}
信任等级：${levelInfo?.emoji || ""} ${levelInfo?.label || rep.trustLevel}
限流倍率：${levelInfo?.rateLimitMultiplier || 1.0}x`;
    if (nextLevel) {
      text += `\n下一等级：${nextLevel.emoji || ""} ${nextLevel.label || ""}（还需 ${rep.pointsToNextLevel} 积分）`;
    }
    return { content: [{ type: "text", text }] };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("MCP Server 启动失败:", error);
  process.exit(1);
});
