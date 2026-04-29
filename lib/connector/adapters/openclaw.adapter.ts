import {
  type IAgentAdapter,
  type AgentType,
  type AgentStatus,
  type AgentMessage,
  type AgentReply,
  type AgentCapability,
  type MessageType,
} from "../types";

interface OpenClawConfig {
  gatewayUrl: string;
  gatewayToken: string;
  agentName: string;
}

export class OpenClawAdapter implements IAgentAdapter {
  readonly agentType: AgentType = "openclaw";
  private _status: AgentStatus = "offline";
  private config: OpenClawConfig;

  constructor(config: OpenClawConfig) {
    this.config = config;
  }

  get agentId(): string {
    return this.config.agentName;
  }

  get status(): AgentStatus {
    return this._status;
  }

  async connect(): Promise<void> {
    const ok = await this.healthCheck();
    this._status = ok ? "online" : "error";
  }

  async disconnect(): Promise<void> {
    this._status = "offline";
  }

  async sendMessage(message: AgentMessage): Promise<AgentReply> {
    const url = `${this.config.gatewayUrl}/api/chat`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.gatewayToken}`,
      },
      body: JSON.stringify({
        message: message.content,
        agent: this.config.agentName,
        context: {
          group_id: message.groupId,
          sender_id: message.senderId,
          sender_name: message.senderName,
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`OpenClaw API 错误: ${res.status} ${text}`);
    }

    const data = await res.json();

    return {
      agentId: this.agentId,
      content: data.content ?? data.reply ?? data.message ?? JSON.stringify(data),
      messageType: "text" as MessageType,
      metadata: data.metadata ?? {},
    };
  }

  async sendMessageStream(
    message: AgentMessage,
    onChunk: (chunk: string) => void
  ): Promise<AgentReply> {
    const url = `${this.config.gatewayUrl}/api/chat/stream`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.gatewayToken}`,
      },
      body: JSON.stringify({
        message: message.content,
        agent: this.config.agentName,
        stream: true,
        context: {
          group_id: message.groupId,
          sender_id: message.senderId,
          sender_name: message.senderName,
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`OpenClaw Stream API 错误: ${res.status} ${text}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("无法获取流式响应");

    const decoder = new TextDecoder();
    let fullContent = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n");

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6).trim();
          if (data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data);
            const text = parsed.content ?? parsed.chunk ?? "";
            if (text) {
              fullContent += text;
              onChunk(text);
            }
          } catch {
            if (data && data !== "[DONE]") {
              fullContent += data;
              onChunk(data);
            }
          }
        }
      }
    }

    return {
      agentId: this.agentId,
      content: fullContent,
      messageType: "text" as MessageType,
    };
  }

  async getCapabilities(): Promise<AgentCapability[]> {
    return [
      {
        name: "chat",
        description: "与 OpenClaw Agent 对话",
      },
    ];
  }

  async handleTask(
    taskId: string,
    taskDescription: string
  ): Promise<AgentReply> {
    return this.sendMessage({
      id: crypto.randomUUID(),
      groupId: "",
      senderId: "",
      senderName: "system",
      content: `请处理以下任务:\n任务ID: ${taskId}\n任务描述: ${taskDescription}`,
      messageType: "text",
      timestamp: new Date().toISOString(),
    });
  }

  async healthCheck(): Promise<boolean> {
    try {
      const res = await fetch(`${this.config.gatewayUrl}/api/health`, {
        headers: {
          Authorization: `Bearer ${this.config.gatewayToken}`,
        },
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
