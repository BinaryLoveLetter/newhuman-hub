import { memoryManager } from "./memory-manager";
import { estimateTokens } from "./embedding";
import type { MemoryContext, MemoryConfig, KnowledgeSearchResult, AgentMemoryRow } from "./types";

const DEFAULT_CONFIG: MemoryConfig = {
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

export class MemoryContextBuilder {
  private config: MemoryConfig;

  constructor(config?: Partial<MemoryConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async buildContext(params: {
    agentId: string;
    userId: string;
    groupId: string;
    currentMessage: string;
  }): Promise<MemoryContext> {
    const [groupMemories, userMemories, knowledgeResults] = await Promise.all([
      memoryManager.getGroupMemories(params.agentId, params.groupId),
      memoryManager.getUserMemories(params.agentId, params.userId),
      memoryManager.retrieveKnowledge(params.agentId, params.currentMessage),
    ]);

    let totalTokens = 0;
    groupMemories.forEach(m => (totalTokens += estimateTokens(m.content)));
    userMemories.forEach(m => (totalTokens += estimateTokens(m.content)));
    knowledgeResults.forEach(r => (totalTokens += estimateTokens(r.chunkContent)));

    if (totalTokens > this.config.maxContextTokens) {
      return this.pruneContext(groupMemories, userMemories, knowledgeResults);
    }

    return { groupMemories, userMemories, knowledgeResults, totalTokens };
  }

  formatContextAsPrompt(context: MemoryContext): string {
    const parts: string[] = [];

    if (context.groupMemories.length) {
      parts.push("【当前群组背景】");
      context.groupMemories.forEach(m => {
        parts.push(`• ${m.content}`);
      });
    }

    if (context.userMemories.length) {
      parts.push("\n【关于这位用户】");
      context.userMemories.forEach(m => {
        parts.push(`• ${m.content}`);
      });
    }

    if (context.knowledgeResults.length) {
      parts.push("\n【参考知识】");
      context.knowledgeResults.forEach(r => {
        parts.push(`来源：${r.knowledgeTitle}`);
        parts.push(r.chunkContent);
      });
    }

    if (parts.length === 0) return "";

    return [
      "以下是你需要了解的背景信息，请据此调整你的回复：",
      "",
      ...parts,
      "",
      "请在回复中自然地运用这些信息，不要生硬地复述。",
    ].join("\n");
  }

  private pruneContext(
    groupMemories: Awaited<ReturnType<typeof memoryManager.getGroupMemories>>,
    userMemories: AgentMemoryRow[],
    knowledgeResults: KnowledgeSearchResult[]
  ): MemoryContext {
    let tokens = 0;
    const max = this.config.maxContextTokens;

    const keptKnowledge = knowledgeResults.slice(0, this.config.maxKnowledgeResults);
    keptKnowledge.forEach(r => (tokens += estimateTokens(r.chunkContent)));

    const keptUserMemories = userMemories.filter(m => {
      const t = estimateTokens(m.content);
      if (tokens + t > max) return false;
      tokens += t;
      return true;
    });

    const keptGroupMemories = groupMemories.filter(m => {
      const t = estimateTokens(m.content);
      if (tokens + t > max) return false;
      tokens += t;
      return true;
    });

    return {
      groupMemories: keptGroupMemories,
      userMemories: keptUserMemories,
      knowledgeResults: keptKnowledge,
      totalTokens: tokens,
    };
  }
}

export const memoryContextBuilder = new MemoryContextBuilder();
