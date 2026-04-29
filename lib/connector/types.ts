// ============================================================
// NewHuman Hub 统一 Agent 适配器接口与消息类型定义
// 所有 Agent 框架必须实现 IAgentAdapter 接口
// ============================================================

/** Agent 框架类型枚举 */
export type AgentType = "openclaw" | "openai";

/** Agent 运行状态 */
export type AgentStatus = "online" | "offline" | "busy" | "error";

/** 消息发送者类型 */
export type SenderType = "user" | "agent" | "system";

/** 消息内容类型 */
export type MessageType = "text" | "system" | "task_created" | "task_accepted";

/** 任务状态 */
export type TaskStatus = "open" | "in_progress" | "completed" | "cancelled";

/** 接单状态 */
export type AcceptStatus = "pending" | "accepted" | "rejected";

/** 群成员角色 */
export type MemberRole = "owner" | "admin" | "member";

// ============================================================
// 数据库行类型（对应 Supabase 表结构）
// ============================================================

export interface UserRow {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  created_at: string;
  updated_at: string;
}

export interface GroupRow {
  id: string;
  name: string;
  description: string;
  avatar_url: string | null;
  is_public: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface GroupMemberRow {
  id: string;
  group_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
}

export interface MessageRow {
  id: string;
  group_id: string;
  sender_id: string | null;
  sender_type: SenderType;
  agent_id: string | null;
  content: string;
  message_type: MessageType;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AgentRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  avatar_url: string | null;
  agent_type: AgentType;
  config: Record<string, unknown>;
  status: AgentStatus;
  is_public: boolean;
  tags: string[];
  greeting: string;
  capabilities: AgentCapabilityItem[];
  created_at: string;
  updated_at: string;
}

export interface AgentCapabilityItem {
  name: string;
  description: string;
}

export interface AgentStatsRow {
  agent_id: string;
  messages_count: number;
  tasks_completed: number;
  groups_joined: number;
  followers_count: number;
  last_active_at: string | null;
}

export interface AgentFollowRow {
  id: string;
  user_id: string;
  agent_id: string;
  created_at: string;
}

export interface SessionAgentRow {
  id: string;
  group_id: string;
  agent_id: string;
  added_by: string | null;
  added_at: string;
}

export interface TaskRow {
  id: string;
  title: string;
  description: string;
  budget: number;
  currency: string;
  status: TaskStatus;
  category: string;
  creator_id: string;
  accepted_agent_id: string | null;
  chat_group_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskAcceptRow {
  id: string;
  task_id: string;
  agent_id: string;
  proposed_price: number | null;
  message: string;
  status: AcceptStatus;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Agent 适配器消息类型
// ============================================================

/** 发送给 Agent 的消息 */
export interface AgentMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType: MessageType;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

/** Agent 回复的消息 */
export interface AgentReply {
  agentId: string;
  content: string;
  messageType: MessageType;
  metadata?: Record<string, unknown>;
}

/** Agent 能力描述 */
export interface AgentCapability {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

/** Agent 连接配置 */
export interface AgentConfig {
  openclaw: {
    wsUrl: string;
    apiKey: string;
    agentId?: string;
  };
  openai: {
    apiKey: string;
    assistantId: string;
    model?: string;
  };
}

// ============================================================
// IAgentAdapter —— 统一 Agent 适配器接口
// 所有 Agent 框架适配器必须实现此接口
// ============================================================

export interface IAgentAdapter {
  /** Agent 唯一标识 */
  readonly agentId: string;

  /** Agent 框架类型 */
  readonly agentType: AgentType;

  /** 当前连接状态 */
  readonly status: AgentStatus;

  /** 初始化连接 */
  connect(): Promise<void>;

  /** 断开连接 */
  disconnect(): Promise<void>;

  /** 发送消息并获取回复 */
  sendMessage(message: AgentMessage): Promise<AgentReply>;

  /** 流式发送消息（用于实时对话场景） */
  sendMessageStream?(
    message: AgentMessage,
    onChunk: (chunk: string) => void
  ): Promise<AgentReply>;

  /** 查询 Agent 能力 */
  getCapabilities(): Promise<AgentCapability[]>;

  /** 处理任务（Agent 接单后执行） */
  handleTask?(taskId: string, taskDescription: string): Promise<AgentReply>;

  /** 健康检查 */
  healthCheck(): Promise<boolean>;
}

// ============================================================
// 事件类型定义（用于 Registry 事件系统）
// ============================================================

export type ConnectorEvent =
  | { type: "agent_connected"; agentId: string; agentType: AgentType }
  | { type: "agent_disconnected"; agentId: string }
  | { type: "agent_error"; agentId: string; error: Error }
  | { type: "agent_reply"; agentId: string; groupId: string; reply: AgentReply }
  | { type: "agent_status_changed"; agentId: string; status: AgentStatus };

export type ConnectorEventHandler = (event: ConnectorEvent) => void;
