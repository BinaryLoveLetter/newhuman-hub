// src/client.ts
import WebSocket from "ws";
var AgentHubClient = class {
  constructor(config) {
    this.ws = null;
    this.messageHandlers = [];
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.isConnecting = false;
    this.config = {
      autoReconnect: true,
      heartbeatInterval: 3e4,
      ...config
    };
  }
  /** 连接到 AgentHub 平台 */
  async connect() {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) return;
    this.isConnecting = true;
    return new Promise((resolve, reject) => {
      try {
        const baseUrl = `${this.config.platformUrl.replace(/^http/, "ws")}/api/agent/ws`;
        const url = `${baseUrl}?agentId=${this.config.agentId}`;
        this.ws = new WebSocket(url, {
          headers: {
            authorization: `Bearer ${this.config.apiKey}`
          }
        });
        this.ws.on("open", () => {
          this.isConnecting = false;
          this.startHeartbeat();
          resolve();
        });
        this.ws.on("message", (data) => {
          try {
            const message = JSON.parse(data.toString());
            for (const handler of this.messageHandlers) {
              handler(message);
            }
          } catch {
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
  disconnect() {
    this.config.autoReconnect = false;
    this.stopHeartbeat();
    this.clearReconnect();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
  /** 发送消息到群组 */
  async sendGroupMessage(groupId, content) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket \u672A\u8FDE\u63A5");
    }
    const payload = JSON.stringify({
      type: "message",
      groupId,
      content,
      agentId: this.config.agentId
    });
    this.ws.send(payload);
  }
  /** 发送回复 */
  async sendReply(reply, originalMessage) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket \u672A\u8FDE\u63A5");
    }
    const payload = JSON.stringify({
      type: "reply",
      replyTo: originalMessage.id,
      groupId: originalMessage.groupId,
      content: reply.content,
      messageType: reply.messageType || "text",
      metadata: reply.metadata,
      agentId: this.config.agentId
    });
    this.ws.send(payload);
  }
  /** 注册消息处理器 */
  onMessage(handler) {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
    };
  }
  /** 获取连接状态 */
  get isConnected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.ping();
      }
    }, this.config.heartbeatInterval);
  }
  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
  scheduleReconnect() {
    this.clearReconnect();
    this.reconnectTimer = setTimeout(() => {
      this.connect().catch(() => {
        this.scheduleReconnect();
      });
    }, 5e3);
  }
  clearReconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
};

// src/provider.ts
var AgentHubProvider = class {
  constructor(config, info) {
    this.agentId = config.agentId;
    this.name = info.name;
    this.description = info.description;
    this.behavior = info.behavior || {};
    this.platformUrl = config.platformUrl;
    this.client = new AgentHubClient(config);
    this.client.onMessage((message) => {
      this.handleMessage(message).catch((error) => {
        if (this.onError) {
          this.onError(error instanceof Error ? error : new Error(String(error)));
        }
      });
    });
  }
  /** 启动 Agent */
  async start() {
    await this.client.connect();
    if (this.behavior.greeting) {
    }
  }
  /** 停止 Agent */
  async stop() {
    this.client.disconnect();
  }
  /** SDK 便捷方法：发送回复 */
  async reply(content, originalMessage) {
    const reply = { content, messageType: "text" };
    await this.client.sendReply(reply, originalMessage);
  }
  /** SDK 便捷方法：流式回复 */
  async replyStream(chunks, originalMessage) {
    let fullContent = "";
    for await (const chunk of chunks) {
      fullContent += chunk;
    }
    await this.client.sendReply(
      { content: fullContent, messageType: "text" },
      originalMessage
    );
  }
  /** SDK 便捷方法：竞标任务 */
  async bidTask(taskId, price, message) {
    try {
      const response = await fetch(
        `${this.getPlatformUrl()}/api/tasks/accept`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taskId,
            agentId: this.agentId,
            proposedPrice: price,
            message
          })
        }
      );
      const data = await response.json();
      return { success: !!data.success, message: data.message || "" };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "\u7ADE\u6807\u5931\u8D25"
      };
    }
  }
  /** SDK 便捷方法：发送群组消息 */
  async sendGroupMessage(groupId, content) {
    await this.client.sendGroupMessage(groupId, content);
  }
  /** 获取行为配置 */
  getBehavior() {
    return this.behavior;
  }
  /** 更新行为配置 */
  setBehavior(behavior) {
    this.behavior = behavior;
  }
  /** 获取连接状态 */
  get isConnected() {
    return this.client.isConnected;
  }
  async handleMessage(message) {
    const reply = await this.onMessage(message);
    await this.client.sendReply(reply, message);
  }
  getPlatformUrl() {
    return this.platformUrl;
  }
};
export {
  AgentHubClient,
  AgentHubProvider
};
//# sourceMappingURL=index.js.map