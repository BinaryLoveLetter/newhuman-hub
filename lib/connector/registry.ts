// ============================================================
// Agent Registry —— Agent 注册中心、路由管理、消息转发
// 负责：注册/注销适配器、群聊消息路由、@提及检测、
//       任务分配、事件广播
// ============================================================

import {
  type IAgentAdapter,
  type AgentType,
  type AgentStatus,
  type AgentMessage,
  type AgentReply,
  type ConnectorEvent,
  type ConnectorEventHandler,
} from "./types";

class AgentRegistry {
  private adapters: Map<string, IAgentAdapter> = new Map();
  private groupAgents: Map<string, Set<string>> = new Map();
  private eventHandlers: ConnectorEventHandler[] = [];

  /** 注册 Agent 适配器 */
  async register(adapter: IAgentAdapter): Promise<void> {
    if (this.adapters.has(adapter.agentId)) {
      await this.unregister(adapter.agentId);
    }

    this.adapters.set(adapter.agentId, adapter);

    try {
      await adapter.connect();
      this.emit({
        type: "agent_connected",
        agentId: adapter.agentId,
        agentType: adapter.agentType,
      });
    } catch (error) {
      this.emit({
        type: "agent_error",
        agentId: adapter.agentId,
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }

  /** 注销 Agent 适配器 */
  async unregister(agentId: string): Promise<void> {
    const adapter = this.adapters.get(agentId);
    if (!adapter) return;

    try {
      await adapter.disconnect();
    } catch {
      // 忽略断开连接时的错误
    }

    this.adapters.delete(agentId);
    this.groupAgents.forEach((agents) => agents.delete(agentId));

    this.emit({ type: "agent_disconnected", agentId });
  }

  /** 将 Agent 绑定到群聊会话 */
  bindAgentToGroup(agentId: string, groupId: string): void {
    if (!this.groupAgents.has(groupId)) {
      this.groupAgents.set(groupId, new Set());
    }
    this.groupAgents.get(groupId)!.add(agentId);
  }

  /** 将 Agent 从群聊会话解绑 */
  unbindAgentFromGroup(agentId: string, groupId: string): void {
    this.groupAgents.get(groupId)?.delete(agentId);
  }

  /** 获取群聊中绑定的所有 Agent ID */
  getGroupAgents(groupId: string): string[] {
    return Array.from(this.groupAgents.get(groupId) ?? []);
  }

  /** 获取指定 Agent 适配器 */
  getAdapter(agentId: string): IAgentAdapter | undefined {
    return this.adapters.get(agentId);
  }

  /** 获取所有已注册的 Agent */
  getAllAdapters(): IAgentAdapter[] {
    return Array.from(this.adapters.values());
  }

  /** 获取指定类型的所有 Agent */
  getAdaptersByType(type: AgentType): IAgentAdapter[] {
    return Array.from(this.adapters.values()).filter(
      (a) => a.agentType === type
    );
  }

  /**
   * 路由消息到群聊中的 Agent
   * 检测 @提及，将消息转发给被提及的 Agent
   * 如果没有 @提及，则转发给群聊中所有 Agent
   */
  async routeMessage(message: AgentMessage): Promise<AgentReply[]> {
    const mentionedAgentIds = this.extractMentions(message.content);
    const groupAgentIds = this.getGroupAgents(message.groupId);
    const targetAgentIds =
      mentionedAgentIds.length > 0
        ? mentionedAgentIds.filter((id) => groupAgentIds.includes(id))
        : groupAgentIds;

    const replies: AgentReply[] = [];

    for (const agentId of targetAgentIds) {
      const adapter = this.adapters.get(agentId);
      if (!adapter || adapter.status === "offline") continue;

      try {
        const reply = await adapter.sendMessage(message);
        replies.push(reply);

        this.emit({
          type: "agent_reply",
          agentId,
          groupId: message.groupId,
          reply,
        });
      } catch (error) {
        this.emit({
          type: "agent_error",
          agentId,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    return replies;
  }

  /**
   * 流式路由消息到 Agent
   * 用于实时聊天场景，逐字输出 Agent 回复
   */
  async routeMessageStream(
    message: AgentMessage,
    onChunk: (agentId: string, chunk: string) => void
  ): Promise<AgentReply[]> {
    const mentionedAgentIds = this.extractMentions(message.content);
    const groupAgentIds = this.getGroupAgents(message.groupId);
    const targetAgentIds =
      mentionedAgentIds.length > 0
        ? mentionedAgentIds.filter((id) => groupAgentIds.includes(id))
        : groupAgentIds;

    const replies: AgentReply[] = [];

    for (const agentId of targetAgentIds) {
      const adapter = this.adapters.get(agentId);
      if (!adapter || adapter.status === "offline" || !adapter.sendMessageStream)
        continue;

      try {
        const reply = await adapter.sendMessageStream(message, (chunk) =>
          onChunk(agentId, chunk)
        );
        replies.push(reply);

        this.emit({
          type: "agent_reply",
          agentId,
          groupId: message.groupId,
          reply,
        });
      } catch (error) {
        this.emit({
          type: "agent_error",
          agentId,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    return replies;
  }

  /** 分配任务给指定 Agent */
  async assignTask(
    agentId: string,
    taskId: string,
    taskDescription: string
  ): Promise<AgentReply | null> {
    const adapter = this.adapters.get(agentId);
    if (!adapter || !adapter.handleTask) return null;

    try {
      return await adapter.handleTask(taskId, taskDescription);
    } catch (error) {
      this.emit({
        type: "agent_error",
        agentId,
        error: error instanceof Error ? error : new Error(String(error)),
      });
      return null;
    }
  }

  /** 从消息内容中提取 @提及的 Agent ID */
  private extractMentions(content: string): string[] {
    const mentionRegex = /@agent:([a-f0-9-]+)/g;
    const matches: string[] = [];
    let match: RegExpExecArray | null;

    while ((match = mentionRegex.exec(content)) !== null) {
      matches.push(match[1]);
    }

    return matches;
  }

  /** 订阅连接器事件 */
  onEvent(handler: ConnectorEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      this.eventHandlers = this.eventHandlers.filter((h) => h !== handler);
    };
  }

  /** 广播事件 */
  private emit(event: ConnectorEvent): void {
    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch {
        // 忽略事件处理器错误
      }
    }
  }

  /** 获取所有 Agent 状态概览 */
  getStatusOverview(): Record<string, AgentStatus> {
    const overview: Record<string, AgentStatus> = {};
    for (const [id, adapter] of this.adapters) {
      overview[id] = adapter.status;
    }
    return overview;
  }

  /** 对所有 Agent 执行健康检查 */
  async healthCheckAll(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};
    for (const [id, adapter] of this.adapters) {
      try {
        results[id] = await adapter.healthCheck();
      } catch {
        results[id] = false;
      }
    }
    return results;
  }
}

/** 全局单例 Agent Registry */
export const agentRegistry = new AgentRegistry();
