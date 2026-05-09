// ============================================================
// OpenClaw Agent 适配器 —— WebSocket 实现
// 通过 WebSocket 长连接与 OpenClaw Gateway 通信
// 支持：持久连接、消息收发、流式输出、自动重连、心跳保活
// ============================================================

import WebSocket from "ws";
import {
  type IAgentAdapter,
  type AgentType,
  type AgentStatus,
  type AgentMessage,
  type AgentReply,
  type AgentCapability,
  type MessageType,
} from "../types";
import { AgentLogger } from "@/lib/observability/logger";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("OpenClawAdapter");

/** OpenClaw 适配器配置 */
interface OpenClawConfig {
  /** WebSocket 网关地址，如 ws://localhost:18789/ws */
  wsUrl: string;
  /** 网关认证 Token */
  gatewayToken: string;
  /** OpenClaw 中的 Agent 名称 */
  agentName: string;
}

/** WebSocket 消息类型定义 */
interface WsMessage {
  type: "chat" | "chat_stream" | "task" | "capabilities" | "health" | "pong" | "error";
  request_id?: string;
  agent?: string;
  message?: string;
  content?: string;
  chunk?: string;
  stream?: boolean;
  context?: {
    group_id?: string;
    sender_id?: string;
    sender_name?: string;
    memory_context?: string;
  };
  task_id?: string;
  task_description?: string;
  metadata?: Record<string, unknown>;
  capabilities?: AgentCapability[];
  done?: boolean;
}

/** 待响应的请求回调 */
interface PendingRequest {
  resolve: (reply: AgentReply) => void;
  reject: (error: Error) => void;
  onChunk?: (chunk: string) => void;
  fullContent: string;
  isStream: boolean;
}

export class OpenClawAdapter implements IAgentAdapter {
  readonly agentType: AgentType = "openclaw";
  private _status: AgentStatus = "offline";
  private config: OpenClawConfig;

  /** WebSocket 连接实例 */
  private ws: WebSocket | null = null;

  /** 待响应的请求映射（request_id → 回调） */
  private pendingRequests: Map<string, PendingRequest> = new Map();

  /** 重连定时器 */
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  /** 心跳定时器 */
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  /** 重连次数（指数退避） */
  private reconnectAttempts = 0;

  /** 最大重连次数 */
  private readonly MAX_RECONNECT_ATTEMPTS = 10;

  /** 是否主动断开（不需要重连） */
  private intentionalDisconnect = false;

  constructor(config: OpenClawConfig) {
    this.config = config;
  }

  get agentId(): string {
    return this.config.agentName;
  }

  get status(): AgentStatus {
    return this._status;
  }

  /** 建立 WebSocket 长连接 */
  async connect(): Promise<void> {
    this.intentionalDisconnect = false;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }

    return new Promise((resolve, reject) => {
      let resolved = false;

      try {
        const url = this.buildWsUrl();
        this.ws = new WebSocket(url, {
          headers: {
            Authorization: `Bearer ${this.config.gatewayToken}`,
          },
        });

        this.ws.on("open", () => {
          this._status = "online";
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          resolved = true;
          resolve();
        });

        this.ws.on("message", (data: WebSocket.Data) => {
          this.handleMessage(data);
        });

        this.ws.on("close", (code: number, reason: Buffer) => {
          this.stopHeartbeat();
          this._status = "offline";

          this.rejectAllPending(
            new Error(`WebSocket 连接关闭: ${code} ${reason.toString()}`)
          );

          if (!this.intentionalDisconnect) {
            this.scheduleReconnect();
          }
        });

        this.ws.on("error", (error: Error) => {
          this._status = "error";
          if (!resolved) {
            reject(new Error(`WebSocket 连接失败: ${error.message}`));
          }
        });

        this.ws.on("ping", () => {
          this.ws?.pong();
        });
      } catch (error) {
        this._status = "error";
        reject(
          error instanceof Error
            ? error
            : new Error(`WebSocket 连接异常: ${String(error)}`)
        );
      }
    });
  }

  /** 断开 WebSocket 连接 */
  async disconnect(): Promise<void> {
    this.intentionalDisconnect = true;
    this.stopHeartbeat();
    this.clearReconnectTimer();
    this.rejectAllPending(new Error("适配器已断开连接"));

    if (this.ws) {
      this.ws.close(1000, "主动断开");
      this.ws = null;
    }

    this._status = "offline";
  }

  /** 通过 WebSocket 发送消息并等待完整回复 */
  async sendMessage(message: AgentMessage): Promise<AgentReply> {
    this.ensureConnected();

    const trace = AgentLogger.startTrace(message.metadata?.traceId as string | undefined);
    const requestId = message.id || crypto.randomUUID();

    const wsMsg: WsMessage = {
      type: "chat",
      request_id: requestId,
      agent: this.config.agentName,
      message: message.content,
      context: {
        group_id: message.groupId,
        sender_id: message.senderId,
        sender_name: message.senderName,
        memory_context: (message.metadata?.memoryContext as string) || undefined,
      },
    };

    try {
      const reply = await this.sendAndWait(requestId, wsMsg, false);

      await AgentLogger.endTrace(trace, {
        agentId: this.agentId,
        groupId: message.groupId,
        direction: "outbound",
        contentPreview: reply.content.slice(0, 200),
        status: "success",
      });

      return reply;
    } catch (error) {
      await AgentLogger.endTrace(trace, {
        agentId: this.agentId,
        groupId: message.groupId,
        direction: "outbound",
        status: "error",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /** 通过 WebSocket 发送消息并流式接收回复 */
  async sendMessageStream(
    message: AgentMessage,
    onChunk: (chunk: string) => void
  ): Promise<AgentReply> {
    this.ensureConnected();

    const requestId = message.id || crypto.randomUUID();

    const wsMsg: WsMessage = {
      type: "chat_stream",
      request_id: requestId,
      agent: this.config.agentName,
      message: message.content,
      stream: true,
      context: {
        group_id: message.groupId,
        sender_id: message.senderId,
        sender_name: message.senderName,
      },
    };

    return this.sendAndWait(requestId, wsMsg, true, onChunk);
  }

  /** 查询 Agent 能力 */
  async getCapabilities(): Promise<AgentCapability[]> {
    this.ensureConnected();

    const requestId = crypto.randomUUID();

    const wsMsg: WsMessage = {
      type: "capabilities",
      request_id: requestId,
      agent: this.config.agentName,
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error("查询能力超时"));
      }, 10000);

      const originalReject = reject;

      this.pendingRequests.set(requestId, {
        resolve: (reply) => {
          clearTimeout(timeout);
          try {
            const caps = reply.metadata?.capabilities as AgentCapability[] | undefined;
            resolve(caps ?? [{ name: "chat", description: "与 OpenClaw Agent 对话" }]);
          } catch {
            resolve([{ name: "chat", description: "与 OpenClaw Agent 对话" }]);
          }
        },
        reject: (error) => {
          clearTimeout(timeout);
          originalReject(error);
        },
        fullContent: "",
        isStream: false,
      });

      this.sendRaw(wsMsg);
    });
  }

  /** 通过 WebSocket 处理任务 */
  async handleTask(
    taskId: string,
    taskDescription: string
  ): Promise<AgentReply> {
    this.ensureConnected();

    const requestId = crypto.randomUUID();

    const wsMsg: WsMessage = {
      type: "task",
      request_id: requestId,
      agent: this.config.agentName,
      task_id: taskId,
      task_description: taskDescription,
    };

    return this.sendAndWait(requestId, wsMsg, false);
  }

  /** 健康检查（发送 ping 并等待 pong） */
  async healthCheck(): Promise<boolean> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    try {
      const requestId = crypto.randomUUID();

      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          this.pendingRequests.delete(requestId);
          resolve(false);
        }, 5000);

        this.pendingRequests.set(requestId, {
          resolve: () => {
            clearTimeout(timeout);
            resolve(true);
          },
          reject: () => {
            clearTimeout(timeout);
            resolve(false);
          },
          fullContent: "",
          isStream: false,
        });

        const wsMsg: WsMessage = {
          type: "health",
          request_id: requestId,
          agent: this.config.agentName,
        };

        this.sendRaw(wsMsg);
      });
    } catch {
      return false;
    }
  }

  // ============================================================
  // 私有方法
  // ============================================================

  /** 构建 WebSocket URL（将 http/https 转换为 ws/wss） */
  private buildWsUrl(): string {
    let url = this.config.wsUrl;

    if (url.startsWith("http://")) {
      url = url.replace("http://", "ws://");
    } else if (url.startsWith("https://")) {
      url = url.replace("https://", "wss://");
    }

    if (!url.includes("/ws") && !url.includes("/websocket")) {
      url = url.replace(/\/$/, "") + "/ws";
    }

    return url;
  }

  /** 确保连接已建立 */
  private ensureConnected(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接，请先调用 connect()");
    }
  }

  /** 发送原始 WebSocket 消息 */
  private sendRaw(msg: WsMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接");
    }
    this.ws.send(JSON.stringify(msg));
  }

  /** 发送消息并等待回复（支持流式） */
  private sendAndWait(
    requestId: string,
    wsMsg: WsMessage,
    isStream: boolean,
    onChunk?: (chunk: string) => void
  ): Promise<AgentReply> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(isStream ? "流式消息超时" : "消息超时"));
      }, 60000);

      const originalReject = reject;

      this.pendingRequests.set(requestId, {
        resolve: (reply) => {
          clearTimeout(timeout);
          resolve(reply);
        },
        reject: (error) => {
          clearTimeout(timeout);
          originalReject(error);
        },
        onChunk,
        fullContent: "",
        isStream,
      });

      this.sendRaw(wsMsg);
    });
  }

  /** 处理收到的 WebSocket 消息 */
  private handleMessage(data: WebSocket.Data): void {
    try {
      const msg: WsMessage = JSON.parse(data.toString());
      const requestId = msg.request_id;

      if (!requestId) return;

      const pending = this.pendingRequests.get(requestId);
      if (!pending) return;

      if (msg.type === "error") {
        this.pendingRequests.delete(requestId);
        pending.reject(new Error(msg.content ?? msg.message ?? "OpenClaw 返回错误"));
        return;
      }

      if (pending.isStream) {
        const chunk = msg.chunk ?? msg.content ?? "";
        if (chunk) {
          pending.fullContent += chunk;
          pending.onChunk?.(chunk);
        }

        if (msg.done) {
          this.pendingRequests.delete(requestId);
          pending.resolve({
            agentId: this.agentId,
            content: pending.fullContent,
            messageType: "text" as MessageType,
            metadata: msg.metadata ?? {},
          });
        }
      } else {
        this.pendingRequests.delete(requestId);

        if (msg.type === "capabilities") {
          pending.resolve({
            agentId: this.agentId,
            content: "",
            messageType: "text" as MessageType,
            metadata: { capabilities: msg.capabilities ?? [] },
          });
        } else if (msg.type === "pong" || msg.type === "health") {
          pending.resolve({
            agentId: this.agentId,
            content: "ok",
            messageType: "text" as MessageType,
          });
        } else {
          pending.resolve({
            agentId: this.agentId,
            content: msg.content ?? msg.message ?? "",
            messageType: "text" as MessageType,
            metadata: msg.metadata ?? {},
          });
        }
      }
    } catch (error) {
      log.error("解析 WebSocket 消息失败:", error);
      this.rejectAllPending(new Error("WebSocket 消息解析异常，连接可能已损坏"));
    }
  }

  /** 启动心跳（每 30 秒发送一次 ping） */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.ping();
      }
    }, 30000);
  }

  /** 停止心跳 */
  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /** 调度重连（指数退避策略） */
  private scheduleReconnect(): void {
    if (this.intentionalDisconnect) return;
    if (this.reconnectAttempts >= this.MAX_RECONNECT_ATTEMPTS) {
      this._status = "error";
      return;
    }

    this.clearReconnectTimer();

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;

    this.reconnectTimer = setTimeout(async () => {
      try {
        await this.connect();
      } catch {
        // connect 失败后会再次触发 close 事件，自动重连
      }
    }, delay);
  }

  /** 清除重连定时器 */
  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /** 拒绝所有待处理的请求 */
  private rejectAllPending(error: Error): void {
    for (const [_id, pending] of this.pendingRequests) {
      pending.reject(error);
    }
    this.pendingRequests.clear();
  }
}
