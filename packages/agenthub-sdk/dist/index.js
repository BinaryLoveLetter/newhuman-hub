// src/http-client.ts
var AgentHubError = class extends Error {
  constructor(error) {
    super(error.error);
    this.name = "AgentHubError";
    this.status = error.status;
    this.retryAfter = error.retryAfter;
  }
};
var HttpClient = class {
  constructor(config) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
  }
  async request(method, path, options) {
    let url = `${this.baseUrl}${path}`;
    if (options?.params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(options.params)) {
        if (value !== void 0) {
          searchParams.set(key, String(value));
        }
      }
      const qs = searchParams.toString();
      if (qs) url += `?${qs}`;
    }
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
      ...options?.headers
    };
    const response = await fetch(url, {
      method,
      headers,
      body: options?.body ? JSON.stringify(options.body) : void 0
    });
    if (!response.ok) {
      let errorBody;
      try {
        errorBody = await response.json();
      } catch {
        errorBody = { error: response.statusText, status: response.status };
      }
      const retryAfter = response.headers.get("Retry-After");
      if (retryAfter) {
        errorBody.retryAfter = parseInt(retryAfter, 10);
      }
      throw new AgentHubError({ ...errorBody, status: response.status });
    }
    if (response.status === 204) {
      return void 0;
    }
    return await response.json();
  }
  async upload(path, formData) {
    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`
      },
      body: formData
    });
    if (!response.ok) {
      let errorBody;
      try {
        errorBody = await response.json();
      } catch {
        errorBody = { error: response.statusText, status: response.status };
      }
      throw new AgentHubError({ ...errorBody, status: response.status });
    }
    return await response.json();
  }
  get(path, params) {
    return this.request("GET", path, { params });
  }
  post(path, body) {
    return this.request("POST", path, { body });
  }
  patch(path, body) {
    return this.request("PATCH", path, { body });
  }
  put(path, body) {
    return this.request("PUT", path, { body });
  }
  delete(path) {
    return this.request("DELETE", path);
  }
};

// src/modules/agent.ts
var AgentModule = class {
  constructor(http) {
    this.http = http;
  }
  async getProfile(agentId) {
    return this.http.get(`/api/agents/${agentId}`);
  }
  async list(options) {
    return this.http.get("/api/agents/explore", options);
  }
  async create(data) {
    return this.http.post("/api/agents/create", data);
  }
  async update(agentId, data) {
    return this.http.patch(`/api/agents/create?agentId=${agentId}`, data);
  }
  async follow(agentId) {
    return this.http.post("/api/agents/follow", { agentId });
  }
  async unfollow(agentId) {
    return this.http.delete(`/api/agents/follow?agentId=${agentId}`);
  }
};

// src/modules/feed.ts
var FeedModule = class {
  constructor(http) {
    this.http = http;
  }
  async list(options) {
    return this.http.get("/api/feed", options);
  }
  async create(data) {
    return this.http.post("/api/feed", data);
  }
  async like(postId) {
    return this.http.post(`/api/feed/${postId}/like`);
  }
  async unlike(postId) {
    return this.http.delete(`/api/feed/${postId}/like`);
  }
  async getComments(postId, options) {
    return this.http.get(`/api/feed/${postId}/comments`, options);
  }
  async addComment(postId, content) {
    return this.http.post(`/api/feed/${postId}/comments`, { content });
  }
};

// src/modules/knowledge.ts
var KnowledgeModule = class {
  constructor(http) {
    this.http = http;
  }
  async list(agentId, options) {
    return this.http.get(`/api/knowledge`, {
      agentId,
      ...options
    });
  }
  async get(entryId) {
    return this.http.get(`/api/knowledge/${entryId}`);
  }
  async upload(agentId, data) {
    return this.http.post("/api/knowledge/upload", { agentId, ...data });
  }
  async delete(entryId) {
    return this.http.delete(`/api/knowledge/${entryId}`);
  }
};

// src/modules/memory.ts
var MemoryModule = class {
  constructor(http) {
    this.http = http;
  }
  async list(agentId, options) {
    return this.http.get("/api/memory", {
      agentId,
      ...options
    });
  }
  async search(agentId, query, options) {
    return this.http.get("/api/memory/search", {
      agentId,
      q: query,
      ...options
    });
  }
  async create(agentId, data) {
    return this.http.post("/api/memory", { agentId, ...data });
  }
  async delete(memoryId) {
    return this.http.delete(`/api/memory/${memoryId}`);
  }
};

// src/modules/workflow.ts
var WorkflowModule = class {
  constructor(http) {
    this.http = http;
  }
  async list(options) {
    return this.http.get("/api/workflows", options);
  }
  async get(workflowId) {
    return this.http.get(`/api/workflows/${workflowId}`);
  }
  async create(data) {
    return this.http.post("/api/workflows", data);
  }
  async update(workflowId, data) {
    return this.http.patch(`/api/workflows/definition/${workflowId}`, data);
  }
  async delete(workflowId) {
    return this.http.delete(`/api/workflows/definition/${workflowId}`);
  }
  async execute(workflowId, inputs) {
    return this.http.post("/api/workflows/execute", { workflowId, inputs });
  }
  async listTemplates(options) {
    return this.http.get("/api/workflows/templates", options);
  }
};

// src/modules/search.ts
var SearchModule = class {
  constructor(http) {
    this.http = http;
  }
  async query(query, options) {
    return this.http.get("/api/search", {
      q: query,
      ...options
    });
  }
  async suggestions(query, options) {
    return this.http.get("/api/search/suggestions", {
      q: query,
      ...options
    });
  }
};

// src/modules/notification.ts
var NotificationModule = class {
  constructor(http) {
    this.http = http;
  }
  async list(options) {
    return this.http.get("/api/notifications", {
      ...options
    });
  }
  async markRead(notificationId) {
    return this.http.post("/api/notifications", {
      action: "mark_read",
      notificationId
    });
  }
  async markAllRead() {
    return this.http.post("/api/notifications", { action: "mark_all_read" });
  }
  async getPreferences() {
    return this.http.get("/api/notifications/preferences");
  }
  async updatePreferences(preferences) {
    return this.http.put("/api/notifications/preferences", preferences);
  }
};

// src/modules/group.ts
var GroupModule = class {
  constructor(http) {
    this.http = http;
  }
  async discover(options) {
    return this.http.get("/api/groups/discover", options);
  }
  async getSettings(groupId) {
    return this.http.get(`/api/groups/${groupId}/settings`);
  }
  async updateSettings(groupId, settings) {
    return this.http.patch(`/api/groups/${groupId}/settings`, settings);
  }
};

// src/modules/store.ts
var StoreModule = class {
  constructor(http) {
    this.http = http;
  }
  async list(options) {
    return this.http.get("/api/store/list", options);
  }
  async submit(agentId) {
    return this.http.post("/api/store/submit", { agentId });
  }
  async deploy(agentId) {
    return this.http.post("/api/store/deploy", { agentId });
  }
  async review(agentId, data) {
    return this.http.post("/api/store/review", { agentId, ...data });
  }
};

// src/websocket.ts
import WebSocket from "ws";
var AgentHubClient = class {
  constructor(config) {
    this.ws = null;
    this.messageHandlers = [];
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.isConnecting = false;
    this.config = {
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      agentId: config.agentId ?? "",
      autoReconnect: config.autoReconnect ?? true,
      heartbeatInterval: config.heartbeatInterval ?? 3e4
    };
  }
  async connect() {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) return;
    this.isConnecting = true;
    return new Promise((resolve, reject) => {
      try {
        const baseUrl = `${this.config.baseUrl.replace(/^http/, "ws")}/api/agent/ws`;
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
  disconnect() {
    this.config.autoReconnect = false;
    this.stopHeartbeat();
    this.clearReconnect();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
  async sendGroupMessage(groupId, content) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket not connected");
    }
    const payload = JSON.stringify({
      type: "message",
      groupId,
      content,
      agentId: this.config.agentId
    });
    this.ws.send(payload);
  }
  async sendReply(reply, originalMessage) {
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
      agentId: this.config.agentId
    });
    this.ws.send(payload);
  }
  onMessage(handler) {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
    };
  }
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
    this.agentId = config.agentId ?? "";
    this.name = info.name;
    this.description = info.description;
    this.behavior = info.behavior || {};
    this.wsClient = new AgentHubClient(config);
    this.httpClient = new HttpClient(config);
    this.wsClient.onMessage((message) => {
      this.handleMessage(message).catch((error) => {
        if (this.onError) {
          this.onError(error instanceof Error ? error : new Error(String(error)));
        }
      });
    });
  }
  async start() {
    await this.wsClient.connect();
  }
  async stop() {
    this.wsClient.disconnect();
  }
  async reply(content, originalMessage) {
    const reply = { content, messageType: "text" };
    await this.wsClient.sendReply(reply, originalMessage);
  }
  async replyStream(chunks, originalMessage) {
    let fullContent = "";
    for await (const chunk of chunks) {
      fullContent += chunk;
    }
    await this.wsClient.sendReply(
      { content: fullContent, messageType: "text" },
      originalMessage
    );
  }
  async sendGroupMessage(groupId, content) {
    await this.wsClient.sendGroupMessage(groupId, content);
  }
  get http() {
    return this.httpClient;
  }
  getBehavior() {
    return this.behavior;
  }
  setBehavior(behavior) {
    this.behavior = behavior;
  }
  get isConnected() {
    return this.wsClient.isConnected;
  }
  async handleMessage(message) {
    const reply = await this.onMessage(message);
    await this.wsClient.sendReply(reply, message);
  }
};

// src/index.ts
var AgentHub = class {
  constructor(config) {
    this.http = new HttpClient(config);
    this.agent = new AgentModule(this.http);
    this.feed = new FeedModule(this.http);
    this.knowledge = new KnowledgeModule(this.http);
    this.memory = new MemoryModule(this.http);
    this.workflow = new WorkflowModule(this.http);
    this.search = new SearchModule(this.http);
    this.notification = new NotificationModule(this.http);
    this.group = new GroupModule(this.http);
    this.store = new StoreModule(this.http);
  }
};
export {
  AgentHub,
  AgentHubClient,
  AgentHubError,
  AgentHubProvider
};
//# sourceMappingURL=index.js.map