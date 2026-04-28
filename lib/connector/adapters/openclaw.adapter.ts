// ============================================================
// OpenClaw Agent 适配器
// 通过 WebSocket 连接 OpenClaw 服务，实现 IAgentAdapter 接口
// ============================================================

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
  wsUrl: string;
  apiKey: string;
  agentId: string;
}

interface OpenClawWSMessage {
  type: "chat" | "task" | "capability" | "health" | "status";
  id: string;
  payload: Record<string, unknown>;
  reply_to?: string;
}

export class OpenClawAdapter implements IAgentAdapter {
  readonly agentType: AgentType = "openclaw";
  private _status: AgentStatus = "offline";
  private ws: WebSocket | null = null;
  private pendingRequests: Map<
    string,
    {
      resolve: (value: unknown) => void;
      reject: (reason: Error) => void;
      timeout: ReturnType<typeof setTimeout>;
    }
  > = new Map();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private config: OpenClawConfig;

  constructor(config: OpenClawConfig) {
    this.config = config;
  }

  get agentId(): string {
    return this.config.agentId;
  }

  get status(): AgentStatus {
    return this._status;
  }

  /** 建立 WebSocket 连接 */
  async connect(): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    return new Promise((resolve, reject) => {
      try {
        const url = new URL(this.config.wsUrl);
        url.searchParams.set("apiKey", this.config.apiKey);
        url.searchParams.set("agentId", this.config.agentId);

        this.ws = new WebSocket(url.toString());
        this._status = "offline";

        this.ws.onopen = () => {
          this._status = "online";
          this.clearReconnectTimer();
          resolve();
        };

        this.ws.onclose = () => {
          this._status = "offline";
          this.cleanupPendingRequests(new Error("WebSocket 连接已关闭"));
          this.scheduleReconnect();
        };

        this.ws.onerror = (event) => {
          this._status = "error";
          reject(new Error("WebSocket 连接失败"));
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };
      } catch (error) {
        this._status = "error";
        reject(error);
      }
    });
  }

  /** 断开 WebSocket 连接 */
  async disconnect(): Promise<void> {
    this.clearReconnectTimer();
    this.cleanupPendingRequests(new Error("适配器已断开连接"));

    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      this.ws.close();
      this.ws = null;
    }

    this._status = "offline";
  }

  /** 发送聊天消息给 OpenClaw Agent */
  async sendMessage(message: AgentMessage): Promise<AgentReply> {
    const requestId = crypto.randomUUID();

    const wsMessage: OpenClawWSMessage = {
      type: "chat",
      id: requestId,
      payload: {
        content: message.content,
        group_id: message.groupId,
        sender_id: message.senderId,
        sender_name: message.senderName,
        message_type: message.messageType,
        metadata: message.metadata ?? {},
        timestamp: message.timestamp,
      },
    };

    const response = await this.sendRequest(requestId, wsMessage);

    return {
      agentId: this.agentId,
      content: (response as Record<string, unknown>).content as string,
      messageType: (((response as Record<string, unknown>).message_type as string) || "text") as MessageType,
      metadata: (response as Record<string, unknown>).metadata as Record<string, unknown>,
    };
  }

  /** 流式发送消息（OpenClaw 通过 WebSocket 分片返回） */
  async sendMessageStream(
    message: AgentMessage,
    onChunk: (chunk: string) => void
  ): Promise<AgentReply> {
    const requestId = crypto.randomUUID();

    const wsMessage: OpenClawWSMessage = {
      type: "chat",
      id: requestId,
      payload: {
        content: message.content,
        group_id: message.groupId,
        sender_id: message.senderId,
        sender_name: message.senderName,
        stream: true,
        message_type: message.messageType,
        metadata: message.metadata ?? {},
        timestamp: message.timestamp,
      },
    };

    const fullContent = await this.sendStreamRequest(
      requestId,
      wsMessage,
      onChunk
    );

    return {
      agentId: this.agentId,
      content: fullContent,
      messageType: "text",
    };
  }

  /** 查询 Agent 能力 */
  async getCapabilities(): Promise<AgentCapability[]> {
    const requestId = crypto.randomUUID();

    const wsMessage: OpenClawWSMessage = {
      type: "capability",
      id: requestId,
      payload: {},
    };

    const response = await this.sendRequest(requestId, wsMessage);

    return (response as Record<string, unknown>[]).map((cap) => ({
      name: cap.name as string,
      description: cap.description as string,
      inputSchema: cap.input_schema as Record<string, unknown> | undefined,
    }));
  }

  /** 处理任务 */
  async handleTask(
    taskId: string,
    taskDescription: string
  ): Promise<AgentReply> {
    const requestId = crypto.randomUUID();

    const wsMessage: OpenClawWSMessage = {
      type: "task",
      id: requestId,
      payload: {
        task_id: taskId,
        task_description: taskDescription,
      },
    };

    const response = await this.sendRequest(requestId, wsMessage);

    return {
      agentId: this.agentId,
      content: (response as Record<string, unknown>).content as string,
      messageType: "text",
      metadata: {
        task_id: taskId,
        result: (response as Record<string, unknown>).result,
      },
    };
  }

  /** 健康检查 */
  async healthCheck(): Promise<boolean> {
    try {
      if (this.ws?.readyState !== WebSocket.OPEN) return false;

      const requestId = crypto.randomUUID();
      const wsMessage: OpenClawWSMessage = {
        type: "health",
        id: requestId,
        payload: {},
      };

      await this.sendRequest(requestId, wsMessage, 5000);
      return true;
    } catch {
      return false;
    }
  }

  /** 发送请求并等待响应 */
  private sendRequest(
    requestId: string,
    message: OpenClawWSMessage,
    timeoutMs = 30000
  ): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState !== WebSocket.OPEN) {
        reject(new Error("WebSocket 未连接"));
        return;
      }

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error("请求超时"));
      }, timeoutMs);

      this.pendingRequests.set(requestId, { resolve, reject, timeout });

      this.ws!.send(JSON.stringify(message));
    });
  }

  /** 发送流式请求 */
  private sendStreamRequest(
    requestId: string,
    message: OpenClawWSMessage,
    onChunk: (chunk: string) => void,
    timeoutMs = 60000
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState !== WebSocket.OPEN) {
        reject(new Error("WebSocket 未连接"));
        return;
      }

      let fullContent = "";
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        resolve(fullContent);
      }, timeoutMs);

      this.pendingRequests.set(requestId, {
        resolve: (data: unknown) => {
          const msg = data as Record<string, unknown>;
          if (msg.done) {
            resolve(fullContent);
          } else if (msg.chunk) {
            fullContent += msg.chunk as string;
            onChunk(msg.chunk as string);
          }
        },
        reject,
        timeout,
      });

      this.ws!.send(JSON.stringify(message));
    });
  }

  /** 处理收到的 WebSocket 消息 */
  private handleMessage(rawData: string | ArrayBuffer | Buffer): void {
    try {
      const data = JSON.parse(
        typeof rawData === "string"
          ? rawData
          : new TextDecoder().decode(rawData)
      ) as OpenClawWSMessage & { done?: boolean; chunk?: string; type: string };

      const pending = this.pendingRequests.get(data.reply_to ?? data.id);
      if (pending) {
        if ((data as { type: string }).type === "error") {
          clearTimeout(pending.timeout);
          this.pendingRequests.delete(data.reply_to ?? data.id);
          pending.reject(new Error((data.payload as { error: string }).error));
        } else {
          pending.resolve(data.payload);
          if (data.done) {
            clearTimeout(pending.timeout);
            this.pendingRequests.delete(data.reply_to ?? data.id);
          }
        }
      }
    } catch {
      // 忽略无法解析的消息
    }
  }

  /** 清理所有待处理请求 */
  private cleanupPendingRequests(error: Error): void {
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    this.pendingRequests.clear();
  }

  /** 调度自动重连 */
  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.connect().catch(() => {
        this.scheduleReconnect();
      });
    }, 5000);
  }

  /** 清除重连定时器 */
  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
