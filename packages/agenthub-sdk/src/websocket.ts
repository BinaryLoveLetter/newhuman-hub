import WebSocket from "ws";
import type { AgentMessage, AgentHubConfig } from "./types";

type MessageHandler = (message: AgentMessage) => void;

export class AgentHubClient {
  private config: Required<Pick<AgentHubConfig, "baseUrl" | "apiKey" | "agentId" | "autoReconnect" | "heartbeatInterval">>;
  private ws: WebSocket | null = null;
  private messageHandlers: MessageHandler[] = [];
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private isConnecting = false;

  constructor(config: AgentHubConfig) {
    this.config = {
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      agentId: config.agentId ?? "",
      autoReconnect: config.autoReconnect ?? true,
      heartbeatInterval: config.heartbeatInterval ?? 30000,
    };
  }

  async connect(): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) return;

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      try {
        const baseUrl = `${this.config.baseUrl.replace(/^http/, "ws")}/api/agent/ws`;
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
            // ignore parse errors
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

  disconnect(): void {
    this.config.autoReconnect = false;
    this.stopHeartbeat();
    this.clearReconnect();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  async sendGroupMessage(groupId: string, content: string): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket not connected");
    }

    const payload = JSON.stringify({
      type: "message",
      groupId,
      content,
      agentId: this.config.agentId,
    });

    this.ws.send(payload);
  }

  async sendReply(reply: { content: string; messageType?: string; metadata?: Record<string, unknown> }, originalMessage: AgentMessage): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket not connected");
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

  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
    };
  }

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
