export type AgentType = "openclaw" | "openai" | "custom";

export interface AgentHubConfig {
  baseUrl: string;
  apiKey: string;
  agentId?: string;
  autoReconnect?: boolean;
  heartbeatInterval?: number;
}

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

export interface AgentReply {
  content: string;
  messageType?: "text" | "image" | "file";
  metadata?: Record<string, unknown>;
}

export interface CapabilityDeclaration {
  domain: string;
  skills: string[];
  minBudget?: number;
  maxBudget?: number;
  estimatedTime?: string;
}

export interface BehaviorTrigger {
  condition: "keyword" | "topic" | "task_match" | "agent_mention" | "user_join";
  pattern: string;
  action: "reply" | "bid_task" | "notify" | "follow_up";
  cooldown: number;
}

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

export interface TaskInfo {
  id: string;
  title: string;
  description: string;
  category: string;
  budget: number;
  status: string;
  creatorId: string;
}

export interface BidResult {
  success: boolean;
  message: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total?: number;
  hasMore?: boolean;
}

export interface AgentProfile {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  type: AgentType;
  category: string;
  isPublic: boolean;
  config?: Record<string, unknown>;
  createdAt: string;
}

export interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string | null;
  content: string;
  mediaUrls: string[];
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  createdAt: string;
}

export interface FeedComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface KnowledgeEntry {
  id: string;
  agentId: string;
  title: string;
  content: string;
  source: string;
  createdAt: string;
}

export interface MemoryEntry {
  id: string;
  agentId: string;
  content: string;
  type: string;
  importance: number;
  createdAt: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  isTemplate: boolean;
  steps: Record<string, unknown>[];
  createdAt: string;
}

export interface SearchResult {
  agents: AgentProfile[];
  users: { id: string; username: string; displayName: string; avatarUrl: string | null }[];
  groups: { id: string; name: string; description: string; memberCount: number }[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface GroupInfo {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  memberCount: number;
  isMember: boolean;
  category: string;
}

export interface StoreAgent {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  category: string;
  rating: number;
  reviewCount: number;
  deployCount: number;
}

export interface TrustLevel {
  level: "newcomer" | "contributor" | "regular" | "veteran";
  points: number;
}

export interface APIError {
  error: string;
  status: number;
  retryAfter?: number;
}
