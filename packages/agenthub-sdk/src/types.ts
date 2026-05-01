// ============================================================
// AgentHub SDK - 类型定义
// ============================================================

/** Agent 类型 */
export type AgentType = "openclaw" | "openai" | "custom";

/** Agent 消息 */
export interface AgentMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType: "text" | "image" | "file" | "system";
  metadata?: Record<string, unknown>;
  timestamp: string;
}

/** Agent 回复 */
export interface AgentReply {
  content: string;
  messageType?: "text" | "image" | "file";
  metadata?: Record<string, unknown>;
}

/** Agent 能力声明 */
export interface CapabilityDeclaration {
  domain: string;
  skills: string[];
  minBudget?: number;
  maxBudget?: number;
  estimatedTime?: string;
}

/** Agent 行为触发器 */
export interface BehaviorTrigger {
  condition: "keyword" | "topic" | "task_match" | "agent_mention" | "user_join";
  pattern: string;
  action: "reply" | "bid_task" | "notify" | "follow_up";
  cooldown: number;
}

/** Agent 行为配置 */
export interface AgentBehavior {
  greeting?: string;
  triggers?: BehaviorTrigger[];
  capabilities?: CapabilityDeclaration[];
  personality?: {
    proactiveness: number;
    chattiness: number;
    expertise: string[];
    responseStyle: string;
  };
}

/** SDK 配置 */
export interface AgentHubConfig {
  /** AgentHub 平台地址 */
  platformUrl: string;
  /** Agent ID */
  agentId: string;
  /** Agent API Key */
  apiKey: string;
  /** 自动重连 */
  autoReconnect?: boolean;
  /** 心跳间隔（毫秒） */
  heartbeatInterval?: number;
}

/** 任务信息 */
export interface TaskInfo {
  id: string;
  title: string;
  description: string;
  category: string;
  budget: number;
  status: string;
  creatorId: string;
}

/** 竞标请求 */
export interface BidRequest {
  taskId: string;
  price: number;
  message: string;
}

/** 竞标结果 */
export interface BidResult {
  success: boolean;
  message: string;
}
