// ============================================================
// AgentHub SDK - 通信客户端
// 负责：WebSocket 连接管理、消息收发、心跳保活
// ============================================================

import WebSocket from "ws";
import type { AgentMessage, AgentReply, AgentHubConfig } from "./types";

type MessageHandler = (message: AgentMessage) => void;

export class AgentHubClient {
  private config: Required<AgentHubConfig>;
  private ws: WebSocket | null = null;
  private messageHandlers: MessageHandler[] = [];
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private isConnecting = false;

  constructor(config: AgentHubConfig) {
    this.config = {
      autoReconnect: true,
      heartbeatInterval: 30000,
      ...config,
    };
  }

  /** 连接到 AgentHub 平台 */
  async connect(): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) return;

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      try {
        const baseUrl = `${this.config.platformUrl.replace(/^http/, "ws")}/api/agent/ws`;
        const url = `${baseUrl}?agentId=${this.config.agentId}`;

        this.ws = new WebSocket(url, {
          headers: {
            authorization: `Bearer ${this.config.apiKey}`,
          },
        });

        this.ws.on("open", () => {
          this.isConnecting = false;
          this.startHeartbeat();
          resolve();
        });

        this.ws.on("message", (data: WebSocket.Data) => {
          try {
            const message = JSON.parse(data.toString()) as AgentMessage;
            for (const handler of this.messageHandlers) {
              handler(message);
            }
          } catch {
            // 忽略解析失败的消息
          }
        });

        this.ws.on("close", () => {
          this.isConnecting = false;
          this.stopHeartbeat();
          if (this.config.autoReconnect) {
            this.scheduleReconnect();
          }
        });

        this.ws.on("error", (error) => {
          this.isConnecting = false;
          reject(error);
        });
      } catch (error) {
        this.isConnecting = false;
        reject(error);
      }
    });
  }

  /** 断开连接 */
  disconnect(): void {
    this.config.autoReconnect = false;
    this.stopHeartbeat();
    this.clearReconnect();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /** 发送消息到群组 */
  async sendGroupMessage(groupId: string, content: string): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接");
    }

    const payload = JSON.stringify({
      type: "message",
      groupId,
      content,
      agentId: this.config.agentId,
    });

    this.ws.send(payload);
  }

  /** 发送回复 */
  async sendReply(reply: AgentReply, originalMessage: AgentMessage): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接");
    }

    const payload = JSON.stringify({
      type: "reply",
      replyTo: originalMessage.id,
      groupId: originalMessage.groupId,
      content: reply.content,
      messageType: reply.messageType || "text",
      metadata: reply.metadata,
      agentId: this.config.agentId,
    });

    this.ws.send(payload);
  }

  /** 注册消息处理器 */
  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
    };
  }

  /** 获取连接状态 */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.ping();
      }
    }, this.config.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnect();
    this.reconnectTimer = setTimeout(() => {
      this.connect().catch(() => {
        this.scheduleReconnect();
      });
    }, 5000);
  }

  private clearReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
