import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateEmbedding, generateEmbeddings, chunkText, estimateTokens } from "./embedding";
import { consolidateBeforeStore } from "./memory-consolidator";
import { extractUserPreferences } from "./preference-extractor";
import { createLogger } from "@/lib/observability/app-logger";
import {
  type AgentMemoryRow,
  type AgentKnowledgeRow,
  type AgentKnowledgeChunkRow,
  type MemorySearchResult,
  type KnowledgeSearchResult,
  type StoreMemoryParams,
  type MemoryConfig,
  type MemoryMetadata,
  DEFAULT_MEMORY_CONFIG,
} from "./types";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const log = createLogger("MemoryManager");

export class MemoryManager {
  private config: MemoryConfig;

  constructor(config?: Partial<MemoryConfig>) {
    this.config = { ...DEFAULT_MEMORY_CONFIG, ...config };
  }

  async storeMemory(params: StoreMemoryParams, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentMemoryRow | null> {
    if (process.env.MEMORY_ENABLED === "false") return null;

    const supabase = externalSupabase || await createClient();

    await this.enforceLimit(supabase, params);

    const consolidation = await consolidateBeforeStore({
      agentId: params.agentId,
      groupId: params.groupId,
      userId: params.userId,
      memoryType: params.memoryType,
      newContent: params.content,
    });

    if (consolidation.action === "skip") return null;

    if (consolidation.action === "update" && consolidation.targetId) {
      const { data, error } = await supabase
        .from("agent_memories")
        .update({
          content: consolidation.mergedContent || params.content,
          importance: params.importance ?? 0.5,
          updated_at: new Date().toISOString(),
        } as never)
        .eq("id", consolidation.targetId)
        .select()
        .single();
      if (error) {
        log.error("记忆更新失败", { error: (error as { message: string }).message });
        return null;
      }
      return data as unknown as AgentMemoryRow;
    }

    const expiresAt =
      params.memoryType === "short_term"
        ? new Date(Date.now() + this.config.shortTermExpiryHours * 3600000).toISOString()
        : null;

    const { data, error } = await supabase
      .from("agent_memories")
      .insert({
        agent_id: params.agentId,
        user_id: params.userId || null,
        group_id: params.groupId || null,
        memory_type: params.memoryType,
        content: params.content,
        importance: params.importance ?? 0.5,
        metadata: (params.metadata || {}) as Record<string, unknown>,
        expires_at: expiresAt,
      } as never)
      .select()
      .single();

    if (error) {
      log.error("记忆存储失败", { error: (error as { message: string }).message });
      return null;
    }
    return data as unknown as AgentMemoryRow;
  }

  async storeConversationSummary(
    agentId: string,
    groupId: string,
    userId: string,
    userMessage: string,
    agentReply: string
  ): Promise<void> {
    const summary = `用户问了：${userMessage.slice(0, 100)}；Agent回答了关于${extractKeywords(agentReply)}的方案`;

    await this.storeMemory({
      agentId,
      groupId,
      memoryType: "short_term",
      content: summary,
      importance: 0.5,
      metadata: { source: "conversation", summary_type: "auto" } as MemoryMetadata,
    });

    const preferences = extractUserPreferences(userMessage);
    for (const pref of preferences) {
      const conflictResolved = await this.detectAndResolveConflict(agentId, userId, pref.content);
      if (!conflictResolved) {
        await this.storeMemory({
          agentId,
          userId,
          memoryType: "long_term",
          content: pref.content,
          importance: pref.confidence,
          metadata: { source: "extracted" } as MemoryMetadata,
        });
      }
    }
  }

  async getGroupMemories(agentId: string, groupId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentMemoryRow[]> {
    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase
      .from("agent_memories")
      .select("*")
      .eq("agent_id", agentId)
      .eq("group_id", groupId)
      .eq("memory_type", "short_term")
      .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
      .order("importance", { ascending: false })
      .limit(this.config.maxShortTermPerGroup);

    if (error) return [];
    return (data || []) as unknown as AgentMemoryRow[];
  }

  async getUserMemories(agentId: string, userId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentMemoryRow[]> {
    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase
      .from("agent_memories")
      .select("*")
      .eq("agent_id", agentId)
      .eq("user_id", userId)
      .eq("memory_type", "long_term")
      .order("importance", { ascending: false })
      .limit(this.config.maxLongTermPerUser);

    if (error) return [];
    return (data || []) as unknown as AgentMemoryRow[];
  }

  async searchMemoriesFts(
    agentId: string,
    query: string,
    userId?: string,
    groupId?: string,
    externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>
  ): Promise<MemorySearchResult[]> {
    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase.rpc("search_memories_fts" as never, {
      p_agent_id: agentId,
      p_query: query,
      p_user_id: userId || null,
      p_group_id: groupId || null,
      p_match_limit: 10,
    } as never);

    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map(row => ({
      memory: row as unknown as AgentMemoryRow,
      rank: row.rank as number,
    }));
  }

  async retrieveKnowledge(agentId: string, query: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<KnowledgeSearchResult[]> {
    const queryEmbedding = await generateEmbedding(query);
    if (!queryEmbedding.length) return [];

    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase.rpc("search_knowledge_chunks" as never, {
      p_agent_id: agentId,
      p_query_embedding: queryEmbedding,
      p_similarity_threshold: this.config.similarityThreshold,
      p_match_limit: this.config.maxKnowledgeResults,
    } as never);

    if (error || !data) return [];

    return (data as Record<string, unknown>[]).map(row => ({
      chunkId: row.chunk_id as string,
      knowledgeId: row.knowledge_id as string,
      chunkIndex: row.chunk_index as number,
      chunkContent: row.chunk_content as string,
      tokenCount: row.token_count as number,
      chunkMetadata: (row.chunk_metadata || {}) as Record<string, unknown>,
      knowledgeTitle: row.knowledge_title as string,
      knowledgeSourceType: row.knowledge_source_type as "text" | "file" | "url",
      similarity: row.similarity as number,
    }));
  }

  async storeKnowledge(params: {
    agentId: string;
    title: string;
    sourceType: "text" | "file" | "url";
    content: string;
    sourceUrl?: string;
    filePath?: string;
    metadata?: Record<string, unknown>;
  }, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentKnowledgeRow | null> {
    const supabase = externalSupabase || await createClient();

    const { count } = await supabase
      .from("agent_knowledge")
      .select("*", { count: "exact", head: true })
      .eq("agent_id", params.agentId);

    if ((count || 0) >= this.config.maxDocumentsPerAgent) {
      log.warn("Agent 知识库已满", { agentId: params.agentId });
      return null;
    }

    const { data: knowledge, error } = await supabase
      .from("agent_knowledge")
      .insert({
        agent_id: params.agentId,
        title: params.title,
        source_type: params.sourceType,
        source_url: params.sourceUrl || null,
        file_path: params.filePath || null,
        status: "processing",
        metadata: params.metadata || {},
      } as never)
      .select()
      .single();

    if (error || !knowledge) {
      log.error("知识库存储失败", { error: (error as { message: string } | null)?.message });
      return null;
    }

    const knowledgeData = knowledge as unknown as { id: string };

    const chunks = chunkText(params.content, this.config.maxChunkTokens);
    const embeddings = await generateEmbeddings(chunks);
    if (!embeddings.length || embeddings.every(e => !e.length)) {
      log.warn("嵌入服务不可用，知识将以无向量形式存储", { agentId: params.agentId });
    }

    const chunkRows = chunks.map((chunk, i) => ({
      knowledge_id: knowledgeData.id,
      agent_id: params.agentId,
      chunk_index: i,
      content: chunk,
      content_embedding: embeddings[i]?.length ? embeddings[i] : null,
      token_count: estimateTokens(chunk),
      metadata: {},
    }));

    const { error: chunkError } = await supabase
      .from("agent_knowledge_chunks")
      .insert(chunkRows as never);

    if (chunkError) {
      await supabase
        .from("agent_knowledge")
        .update({ status: "error", error_message: (chunkError as { message: string }).message } as never)
        .eq("id", knowledgeData.id);
      return null;
    }

    await supabase
      .from("agent_knowledge")
      .update({
        chunk_count: chunks.length,
        total_tokens: chunks.reduce((sum, c) => sum + estimateTokens(c), 0),
        status: "ready",
      } as never)
      .eq("id", knowledgeData.id);

    return knowledge as unknown as AgentKnowledgeRow;
  }

  async deleteMemory(memoryId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<boolean> {
    const supabase = externalSupabase || await createClient();
    const { error } = await supabase.from("agent_memories").delete().eq("id", memoryId);
    return !error;
  }

  async deleteKnowledge(knowledgeId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<boolean> {
    const supabase = externalSupabase || await createClient();
    const { error } = await supabase.from("agent_knowledge").delete().eq("id", knowledgeId);
    return !error;
  }

  async getMemories(agentId: string, memoryType?: "short_term" | "long_term", externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentMemoryRow[]> {
    const supabase = externalSupabase || await createClient();
    let query = supabase
      .from("agent_memories")
      .select("*")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false });

    if (memoryType) query = query.eq("memory_type", memoryType);

    const { data, error } = await query;
    if (error) return [];
    return (data || []) as unknown as AgentMemoryRow[];
  }

  async getKnowledgeList(agentId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentKnowledgeRow[]> {
    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase
      .from("agent_knowledge")
      .select("*")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false });
    if (error) return [];
    return (data || []) as unknown as AgentKnowledgeRow[];
  }

  async getKnowledgeDetail(knowledgeId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentKnowledgeRow | null> {
    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase
      .from("agent_knowledge")
      .select("*")
      .eq("id", knowledgeId)
      .single();

    if (error) return null;
    return data as unknown as AgentKnowledgeRow;
  }

  async getKnowledgeChunks(knowledgeId: string, externalSupabase?: SupabaseClient | ReturnType<typeof createAdminClient>): Promise<AgentKnowledgeChunkRow[]> {
    const supabase = externalSupabase || await createClient();
    const { data, error } = await supabase
      .from("agent_knowledge_chunks")
      .select("*")
      .eq("knowledge_id", knowledgeId)
      .order("chunk_index", { ascending: true });

    if (error) return [];
    return (data || []) as unknown as AgentKnowledgeChunkRow[];
  }

  async cleanupExpiredMemories(): Promise<number> {
    const supabase = await createClient();
    const { error } = await supabase.rpc("cleanup_expired_memories" as never);
    if (error) {
      log.error("过期记忆清理失败", { error: (error as { message: string }).message });
      return 0;
    }
    return 1;
  }

  private async enforceLimit(supabase: SupabaseClient | ReturnType<typeof createAdminClient>, params: StoreMemoryParams): Promise<void> {
    let limit: number;
    let filter: Record<string, unknown>;

    if (params.memoryType === "short_term" && params.groupId) {
      limit = this.config.maxShortTermPerGroup;
      filter = { agent_id: params.agentId, group_id: params.groupId, memory_type: "short_term" };
    } else if (params.memoryType === "long_term" && params.userId) {
      limit = this.config.maxLongTermPerUser;
      filter = { agent_id: params.agentId, user_id: params.userId, memory_type: "long_term" };
    } else {
      return;
    }

    const { count } = await supabase
      .from("agent_memories")
      .select("*", { count: "exact", head: true })
      .match(filter);

    if ((count || 0) >= limit) {
      await supabase
        .from("agent_memories")
        .delete()
        .match(filter)
        .order("importance", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(1);
    }
  }

  private async detectAndResolveConflict(
    agentId: string,
    userId: string,
    newContent: string
  ): Promise<boolean> {
    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("agent_memories")
      .select("id, content")
      .eq("agent_id", agentId)
      .eq("user_id", userId)
      .eq("memory_type", "long_term");

    if (!existing) return false;

    const typedExisting = existing as unknown as { id: string; content: string }[];
    const conflictPairs = [
      { old: /喜欢\s*([\w.#]+)/, neg: /不(?:喜欢|用)\s*([\w.#]+)/ },
      { old: /偏好\s*([\w.#]+)/, neg: /偏好\s*([\w.#]+)/ },
      { old: /用\s*([\w.#]+)/, neg: /不用\s*([\w.#]+)/ },
    ];

    for (const mem of typedExisting) {
      for (const pair of conflictPairs) {
        const oldMatch = mem.content.match(pair.old);
        const newMatch = newContent.match(pair.neg);
        if (oldMatch && newMatch && oldMatch[1] === newMatch[1]) {
          await supabase.from("agent_memories").delete().eq("id", mem.id);
          return true;
        }
      }
    }

    return false;
  }
}

export const memoryManager = new MemoryManager();

function extractKeywords(text: string): string {
  const words = text
    .replace(/[，。！？、；：""''（）【】《》\s]+/g, " ")
    .split(" ")
    .filter(w => w.length >= 2 && w.length <= 8)
    .slice(0, 5);
  return words.join("、") || "相关";
}
