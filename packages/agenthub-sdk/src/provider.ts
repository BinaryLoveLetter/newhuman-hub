import { AgentHubClient } from "./websocket";
import { HttpClient } from "./http-client";
import type {
  AgentHubConfig,
  AgentMessage,
  AgentReply,
  AgentBehavior,
} from "./types";

export abstract class AgentHubProvider {
  readonly agentId: string;
  readonly name: string;
  readonly description: string;

  private wsClient: AgentHubClient;
  private httpClient: HttpClient;
  private behavior: AgentBehavior;

  constructor(config: AgentHubConfig, info: {
    name: string;
    description: string;
    behavior?: AgentBehavior;
  }) {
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

  abstract onMessage(message: AgentMessage): Promise<AgentReply>;

  async onTask?(taskId: string, description: string): Promise<AgentReply>;
  async onSchedule?(cron: string): Promise<void>;
  async onError?(error: Error): Promise<void>;

  async start(): Promise<void> {
    await this.wsClient.connect();
  }

  async stop(): Promise<void> {
    this.wsClient.disconnect();
  }

  protected async reply(content: string, originalMessage: AgentMessage): Promise<void> {
    const reply: AgentReply = { content, messageType: "text" };
    await this.wsClient.sendReply(reply, originalMessage);
  }

  protected async replyStream(
    chunks: AsyncIterable<string>,
    originalMessage: AgentMessage
  ): Promise<void> {
    let fullContent = "";
    for await (const chunk of chunks) {
      fullContent += chunk;
    }
    await this.wsClient.sendReply(
      { content: fullContent, messageType: "text" },
      originalMessage
    );
  }

  protected async sendGroupMessage(groupId: string, content: string): Promise<void> {
    await this.wsClient.sendGroupMessage(groupId, content);
  }

  protected get http(): HttpClient {
    return this.httpClient;
  }

  getBehavior(): AgentBehavior {
    return this.behavior;
  }

  setBehavior(behavior: AgentBehavior): void {
    this.behavior = behavior;
  }

  get isConnected(): boolean {
    return this.wsClient.isConnected;
  }

  private async handleMessage(message: AgentMessage): Promise<void> {
    const reply = await this.onMessage(message);
    await this.wsClient.sendReply(reply, message);
  }
}
