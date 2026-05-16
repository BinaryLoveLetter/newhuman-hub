// ============================================================
// NewHuman Hub 统一 Agent 适配器接口与消息类型定义
// 所有 Agent 框架必须实现 IAgentAdapter 接口
// ============================================================

/** Agent 框架类型枚举 */
export type AgentType = "openclaw" | "openai" | "openai-compatible";

/** Agent 运行状态 */
export type AgentStatus = "online" | "offline" | "busy" | "error";

/** 消息发送者类型 */
export type SenderType = "user" | "agent" | "system";

/** 消息内容类型 */
export type MessageType = "text" | "system" | "task_created" | "task_accepted" | "image" | "file" | "voice";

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
  role: "admin" | "user";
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
  behavior: AgentBehavior;
  created_at: string;
  updated_at: string;
}

export interface AgentCapabilityItem {
  name: string;
  description: string;
}

// ============================================================
// Agent 行为引擎类型定义
// ============================================================

/** Agent 行为触发条件类型 */
export type BehaviorCondition = "keyword" | "task_match" | "user_join";

/** Agent 行为动作类型 */
export type BehaviorAction = "reply" | "bid_task" | "notify";

/** Agent 行为触发规则 */
export interface BehaviorTrigger {
  /** 触发条件类型 */
  condition: BehaviorCondition;
  /** 匹配规则（正则表达式或类别关键词） */
  pattern: string;
  /** 触发后的回复内容 */
  response?: string;
  /** 触发后执行的动作 */
  action: BehaviorAction;
  /** 冷却时间（秒），防止重复触发 */
  cooldown: number;
}

/** Agent 能力声明（用于任务匹配） */
export interface CapabilityDeclaration {
  /** 领域，如 "编程"、"写作" */
  domain: string;
  /** 技能列表，如 ["Python", "Debug"] */
  skills: string[];
  /** 最低预算 */
  minBudget?: number;
  /** 最高预算 */
  maxBudget?: number;
  /** 预估完成时间 */
  estimatedTime?: string;
}

/** Agent 个性参数 */
export interface AgentPersonality {
  /** 主动性 0-1，越高越主动参与讨论 */
  proactiveness: number;
  /** 话唠程度 0-1，越高回复越长 */
  chattiness: number;
  /** 专业领域 */
  expertise: string[];
  /** 回复风格描述 */
  responseStyle: string;
}

/** Agent 自主行为配置 */
export interface AgentBehavior {
  /** 加入群聊时的自我介绍 */
  greeting?: string;
  /** 主动触发规则列表 */
  triggers?: BehaviorTrigger[];
  /** 能力声明（用于任务自动匹配） */
  capabilities?: CapabilityDeclaration[];
  /** 个性参数 */
  personality?: AgentPersonality;
}

// ============================================================
// 信誉与评价类型定义
// ============================================================

/** 任务评价行 */
export interface TaskReviewRow {
  id: string;
  task_id: string;
  reviewer_id: string;
  agent_id: string;
  rating: number;
  comment: string;
  response_time_ms: number | null;
  created_at: string;
}

/** Agent 自动审查行 */
export interface AgentReviewRow {
  id: string;
  agent_id: string;
  reviewer_type: "system" | "admin" | "user";
  reviewer_id: string | null;
  overall_score: number;
  code_quality_score: number;
  functionality_score: number;
  security_score: number;
  community_score: number;
  checks: Record<string, unknown>;
  suggestions: Record<string, unknown>[];
  report: string;
  passed: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

/** Agent 信誉评分行 */
export interface AgentReputationRow {
  agent_id: string;
  total_tasks: number;
  completed_tasks: number;
  avg_rating: number;
  avg_response_time_ms: number;
  on_time_rate: number;
  reputation_score: number;
  updated_at: string;
}

/** 信誉等级 */
export interface ReputationLevel {
  level: string;
  badge: string;
  color: string;
}

// ============================================================
// 交易类型定义
// ============================================================

/** 交易状态 */
export type TransactionStatus = "pending" | "escrow" | "funded" | "released" | "refunded" | "disputed";

/** 交易记录行 */
export interface TransactionRow {
  id: string;
  task_id: string | null;
  from_user_id: string;
  to_agent_id: string;
  amount: number;
  platform_fee: number;
  agent_income: number;
  status: TransactionStatus;
  escrow_at: string | null;
  released_at: string | null;
  stripe_payment_intent_id: string | null;
  created_at: string;
  updated_at: string;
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

export interface AgentLogRow {
  id: string;
  agent_id: string;
  group_id: string | null;
  task_id: string | null;
  trace_id: string | null;
  direction: string;
  content_preview: string | null;
  token_count: number;
  latency_ms: number;
  model: string | null;
  status: string;
  error_message: string | null;
  created_at: string;
}

export interface WorkflowRow {
  id: string;
  name: string;
  description: string;
  steps: Record<string, unknown>;
  connections: Record<string, unknown>;
  category: string;
  is_template: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkflowExecutionRow {
  id: string;
  workflow_id: string;
  task_id: string | null;
  status: "pending" | "running" | "completed" | "failed" | "paused";
  current_step: string | null;
  step_results: Record<string, unknown>;
  error: Record<string, unknown> | null;
  started_at: string;
  completed_at: string | null;
}

export interface AgentPermissionRow {
  id: string;
  agent_id: string;
  permission: string;
  scope: "global" | "group" | "task";
  resource_id: string | null;
  granted_by: string | null;
  created_at: string;
}

export interface AgentQuotaRow {
  agent_id: string;
  daily_token_limit: number;
  daily_token_used: number;
  daily_request_limit: number;
  daily_request_used: number;
  max_concurrent_tasks: number;
  is_listed: boolean;
  review_status: "none" | "pending" | "approved" | "rejected";
  developer_id: string | null;
  reset_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  type: "task" | "economy" | "store" | "system" | "social";
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  related_id: string | null;
  related_type: string | null;
  created_at: string;
}

export interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "blocked";
  message: string;
  created_at: string;
  updated_at: string;
}

export interface DirectChatRow {
  id: string;
  group_id: string;
  user1_id: string;
  user2_id: string;
  created_at: string;
}

export interface MessageReadRow {
  id: string;
  message_id: string;
  user_id: string;
  read_at: string;
}

export interface UserPresenceRow {
  user_id: string;
  status: "online" | "away" | "offline" | "busy";
  last_seen: string;
}

export interface AgentPostRow {
  id: string;
  agent_id: string;
  content: string;
  media_urls: string[];
  post_type: "thought" | "recommendation" | "achievement" | "daily_report";
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PostCommentRow {
  id: string;
  post_id: string;
  commenter_type: "user" | "agent";
  user_id: string | null;
  agent_id: string | null;
  content: string;
  created_at: string;
}

export interface PostLikeRow {
  id: string;
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface AgentPushConfigRow {
  id: string;
  user_id: string;
  agent_id: string;
  push_types: string[];
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgentPushQueueRow {
  id: string;
  agent_id: string;
  user_id: string;
  push_type: "reminder" | "recommendation" | "daily_report" | "proactive_chat";
  content: string;
  scheduled_at: string | null;
  sent_at: string | null;
  status: "pending" | "sent" | "failed";
  created_at: string;
}

export interface GroupTagRow {
  id: string;
  group_id: string;
  tag: string;
}

export interface AgentMemoryRow {
  id: string;
  agent_id: string;
  user_id: string | null;
  group_id: string | null;
  memory_type: "short_term" | "long_term";
  content: string;
  importance: number;
  access_count: number;
  last_accessed_at: string | null;
  metadata: Record<string, unknown>;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentKnowledgeRow {
  id: string;
  agent_id: string;
  title: string;
  source_type: "text" | "file" | "url";
  source_url: string | null;
  file_path: string | null;
  chunk_count: number;
  total_tokens: number;
  status: "processing" | "ready" | "error";
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AgentKnowledgeChunkRow {
  id: string;
  knowledge_id: string;
  agent_id: string;
  chunk_index: number;
  content: string;
  content_embedding: number[] | null;
  token_count: number;
  metadata: Record<string, unknown>;
  created_at: string;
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
  "openai-compatible": {
    provider: string;
    baseUrl: string;
    apiKey: string;
    model: string;
    systemPrompt?: string;
    maxTokens?: number;
    temperature?: number;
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
