// ============================================================
// OpenAI Assistants Agent 适配器
// 通过 OpenAI Assistants API 实现 IAgentAdapter 接口
// ============================================================

import OpenAI from "openai";
import {
  type IAgentAdapter,
  type AgentType,
  type AgentStatus,
  type AgentMessage,
  type AgentReply,
  type AgentCapability,
} from "../types";
import { AgentLogger } from "@/lib/observability/logger";

interface OpenAIAdapterConfig {
  apiKey: string;
  assistantId: string;
  agentId: string;
  model?: string;
}

export class OpenAIAdapter implements IAgentAdapter {
  readonly agentType: AgentType = "openai";
  private _status: AgentStatus = "offline";
  private client: OpenAI;
  private config: OpenAIAdapterConfig;
  private threads: Map<string, string> = new Map();

  constructor(config: OpenAIAdapterConfig) {
    this.config = config;
    this.client = new OpenAI({ apiKey: config.apiKey });
  }

  get agentId(): string {
    return this.config.agentId;
  }

  get status(): AgentStatus {
    return this._status;
  }

  /** 初始化连接（验证 API Key 和 Assistant） */
  async connect(): Promise<void> {
    try {
      await this.client.beta.assistants.retrieve(this.config.assistantId);
      this._status = "online";
    } catch (error) {
      this._status = "error";
      throw new Error(
        `OpenAI Assistant 连接失败: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /** 断开连接（清理线程缓存） */
  async disconnect(): Promise<void> {
    this.threads.clear();
    this._status = "offline";
  }

  /** 发送消息并获取完整回复 */
  async sendMessage(message: AgentMessage): Promise<AgentReply> {
    const trace = AgentLogger.startTrace(message.metadata?.traceId as string | undefined);

    try {
      const threadId = await this.getOrCreateThread(message.groupId);

      const messageContent = this.buildMessageContent(message);

      await this.client.beta.threads.messages.create(threadId, {
        role: "user",
        content: messageContent,
      });

      const run = await this.client.beta.threads.runs.createAndPoll(threadId, {
        assistant_id: this.config.assistantId,
      });

      if (run.status === "failed") {
        throw new Error(
          `OpenAI Assistant 运行失败: ${run.last_error?.message ?? "未知错误"}`
        );
      }

      const messages = await this.client.beta.threads.messages.list(threadId, {
        limit: 1,
        order: "desc",
      });

      const assistantMessage = messages.data[0];
      if (!assistantMessage || assistantMessage.role !== "assistant") {
        return {
          agentId: this.agentId,
          content: "（Agent 无回复）",
          messageType: "text",
        };
      }

      const content = assistantMessage.content
        .filter((block): block is OpenAI.Beta.Threads.Messages.TextContentBlock => block.type === "text")
        .map((block) => block.text.value)
        .join("\n");

      await AgentLogger.endTrace(trace, {
        agentId: this.agentId,
        groupId: message.groupId,
        direction: "outbound",
        contentPreview: content.slice(0, 200),
        model: this.config.model,
        status: "success",
      });

      return {
        agentId: this.agentId,
        content,
        messageType: "text",
      };
    } catch (error) {
      await AgentLogger.endTrace(trace, {
        agentId: this.agentId,
        groupId: message.groupId,
        direction: "outbound",
        model: this.config.model,
        status: "error",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /** 流式发送消息（使用 OpenAI Streaming） */
  async sendMessageStream(
    message: AgentMessage,
    onChunk: (chunk: string) => void
  ): Promise<AgentReply> {
    const threadId = await this.getOrCreateThread(message.groupId);

    await this.client.beta.threads.messages.create(threadId, {
      role: "user",
      content: this.buildMessageContent(message),
    });

    const stream = this.client.beta.threads.runs.stream(threadId, {
      assistant_id: this.config.assistantId,
    });

    let fullContent = "";

    for await (const event of stream) {
      if (
        event.event === "thread.message.delta" &&
        event.data.delta.content
      ) {
        for (const block of event.data.delta.content) {
          if (block.type === "text" && block.text?.value) {
            fullContent += block.text.value;
            onChunk(block.text.value);
          }
        }
      }
    }

    return {
      agentId: this.agentId,
      content: fullContent,
      messageType: "text",
    };
  }

  /** 查询 Agent 能力（基于 Assistant 描述） */
  async getCapabilities(): Promise<AgentCapability[]> {
    try {
      const assistant = await this.client.beta.assistants.retrieve(
        this.config.assistantId
      );

      return [
        {
          name: "general_chat",
          description:
            assistant.instructions ?? "通用对话能力",
        },
        ...((assistant.tools ?? []).map((tool) => ({
          name: tool.type === "function" ? tool.function.name : tool.type,
          description:
            tool.type === "function"
              ? (tool.function.description ?? `${tool.type} 工具`)
              : `${tool.type} 工具`,
          inputSchema:
            tool.type === "function"
              ? tool.function.parameters
              : undefined,
        }))),
      ];
    } catch {
      return [];
    }
  }

  /** 处理任务（通过 Assistant 执行） */
  async handleTask(
    taskId: string,
    taskDescription: string
  ): Promise<AgentReply> {
    const taskMessage: AgentMessage = {
      id: crypto.randomUUID(),
      groupId: `task-${taskId}`,
      senderId: "system",
      senderName: "系统",
      content: `[任务 #${taskId}]\n${taskDescription}\n\n请完成以上任务并返回结果。`,
      messageType: "task_created",
      timestamp: new Date().toISOString(),
    };

    return this.sendMessage(taskMessage);
  }

  /** 健康检查 */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.beta.assistants.retrieve(this.config.assistantId);
      return true;
    } catch {
      this._status = "error";
      return false;
    }
  }

  /** 获取或创建群聊对应的 Thread */
  private async getOrCreateThread(groupId: string): Promise<string> {
    const existingThreadId = this.threads.get(groupId);
    if (existingThreadId) return existingThreadId;

    const thread = await this.client.beta.threads.create({
      metadata: { group_id: groupId },
    });

    this.threads.set(groupId, thread.id);
    return thread.id;
  }

  /** 格式化消息内容（包含上下文信息） */
  private formatMessageContent(message: AgentMessage): string {
    const parts: string[] = [];

    if (message.messageType === "task_created") {
      parts.push("[任务消息]");
    }

    if (message.metadata?.memoryContext) {
      parts.push(message.metadata.memoryContext as string);
      parts.push("");
    }

    parts.push(message.content);

    return parts.join("\n");
  }

  /** 构建消息内容（支持图片 Vision） */
  private buildMessageContent(message: AgentMessage): string | OpenAI.Beta.Threads.Messages.MessageContentPartParam[] {
    const meta = message.metadata as Record<string, unknown> | undefined;
    const attachments = meta?.attachments as { type: string; url: string; file_name: string }[] | undefined;
    const imageAttachments = attachments?.filter(a => a.type === "image") || [];

    if (imageAttachments.length === 0) {
      return this.formatMessageContent(message);
    }

    const parts: OpenAI.Beta.Threads.Messages.MessageContentPartParam[] = [];

    if (message.metadata?.memoryContext) {
      parts.push({ type: "text", text: message.metadata.memoryContext as string });
    }

    parts.push({ type: "text", text: message.content });

    for (const img of imageAttachments) {
      parts.push({ type: "image_url", image_url: { url: img.url, detail: "auto" } });
    }

    return parts;
  }
}
