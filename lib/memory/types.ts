export type MemoryType = "short_term" | "long_term";
export type KnowledgeSourceType = "text" | "file" | "url";
export type KnowledgeStatus = "processing" | "ready" | "error";

export interface AgentMemoryRow {
  id: string;
  agent_id: string;
  user_id: string | null;
  group_id: string | null;
  memory_type: MemoryType;
  content: string;
  importance: number;
  access_count: number;
  last_accessed_at: string | null;
  metadata: MemoryMetadata;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemoryMetadata {
  source?: "conversation" | "manual" | "user_command" | "extracted";
  keywords?: string[];
  summary_type?: "auto" | "manual";
}

export interface AgentKnowledgeRow {
  id: string;
  agent_id: string;
  title: string;
  source_type: KnowledgeSourceType;
  source_url: string | null;
  file_path: string | null;
  chunk_count: number;
  total_tokens: number;
  status: KnowledgeStatus;
  error_message: string | null;
  metadata: KnowledgeMetadata;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeMetadata {
  file_size?: number;
  file_type?: string;
  encoding?: string;
  language?: string;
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

export interface MemorySearchResult {
  memory: AgentMemoryRow;
  rank: number;
}

export interface KnowledgeSearchResult {
  chunkId: string;
  knowledgeId: string;
  chunkIndex: number;
  chunkContent: string;
  tokenCount: number;
  chunkMetadata: Record<string, unknown>;
  knowledgeTitle: string;
  knowledgeSourceType: KnowledgeSourceType;
  similarity: number;
}

export interface MemoryContext {
  groupMemories: AgentMemoryRow[];
  userMemories: AgentMemoryRow[];
  knowledgeResults: KnowledgeSearchResult[];
  totalTokens: number;
}

export interface MemoryConfig {
  maxShortTermPerGroup: number;
  maxLongTermPerUser: number;
  maxKnowledgeResults: number;
  shortTermExpiryHours: number;
  similarityThreshold: number;
  maxContextTokens: number;
  summaryInterval: number;
  maxDocumentsPerAgent: number;
  maxChunksPerDocument: number;
  maxChunkTokens: number;
}

export const DEFAULT_MEMORY_CONFIG: MemoryConfig = {
  maxShortTermPerGroup: 5,
  maxLongTermPerUser: 8,
  maxKnowledgeResults: 3,
  shortTermExpiryHours: 24,
  similarityThreshold: 0.7,
  maxContextTokens: 2000,
  summaryInterval: 10,
  maxDocumentsPerAgent: 20,
  maxChunksPerDocument: 50,
  maxChunkTokens: 500,
};

export interface StoreMemoryParams {
  agentId: string;
  userId?: string;
  groupId?: string;
  memoryType: MemoryType;
  content: string;
  importance?: number;
  metadata?: MemoryMetadata;
}
