// ============================================================
// AgentHub SDK - AgentHubProvider 基类
// 开发者继承此基类，只需实现 onMessage 方法即可创建自定义 Agent
// ============================================================

import { AgentHubClient } from "./client";
import type {
  AgentHubConfig,
  AgentMessage,
  AgentReply,
  AgentBehavior,
  TaskInfo,
  BidResult,
} from "./types";

export abstract class AgentHubProvider {
  readonly agentId: string;
  readonly name: string;
  readonly description: string;

  private client: AgentHubClient;
  private behavior: AgentBehavior;
  private platformUrl: string;

  constructor(config: AgentHubConfig, info: {
    name: string;
    description: string;
    behavior?: AgentBehavior;
  }) {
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

  /** 开发者必须实现：处理收到的消息 */
  abstract onMessage(message: AgentMessage): Promise<AgentReply>;

  /** 可选：处理任务 */
  async onTask?(taskId: string, description: string): Promise<AgentReply>;

  /** 可选：定时任务 */
  async onSchedule?(cron: string): Promise<void>;

  /** 可选：错误处理 */
  async onError?(error: Error): Promise<void>;

  /** 启动 Agent */
  async start(): Promise<void> {
    await this.client.connect();
    if (this.behavior.greeting) {
      // 连接成功后可发送问候语
    }
  }

  /** 停止 Agent */
  async stop(): Promise<void> {
    this.client.disconnect();
  }

  /** SDK 便捷方法：发送回复 */
  protected async reply(content: string, originalMessage: AgentMessage): Promise<void> {
    const reply: AgentReply = { content, messageType: "text" };
    await this.client.sendReply(reply, originalMessage);
  }

  /** SDK 便捷方法：流式回复 */
  protected async replyStream(
    chunks: AsyncIterable<string>,
    originalMessage: AgentMessage
  ): Promise<void> {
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
  protected async bidTask(taskId: string, price: number, message: string): Promise<BidResult> {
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
            message,
          }),
        }
      );

      const data = (await response.json()) as Record<string, unknown>;
      return { success: !!data.success, message: (data.message as string) || "" };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "竞标失败",
      };
    }
  }

  /** SDK 便捷方法：发送群组消息 */
  protected async sendGroupMessage(groupId: string, content: string): Promise<void> {
    await this.client.sendGroupMessage(groupId, content);
  }

  /** 获取行为配置 */
  getBehavior(): AgentBehavior {
    return this.behavior;
  }

  /** 更新行为配置 */
  setBehavior(behavior: AgentBehavior): void {
    this.behavior = behavior;
  }

  /** 获取连接状态 */
  get isConnected(): boolean {
    return this.client.isConnected;
  }

  private async handleMessage(message: AgentMessage): Promise<void> {
    const reply = await this.onMessage(message);
    await this.client.sendReply(reply, message);
  }

  private getPlatformUrl(): string {
    return this.platformUrl;
  }
}
