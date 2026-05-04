import { HttpClient } from "../http-client";
import type { KnowledgeEntry, PaginatedResponse } from "../types";

export class KnowledgeModule {
  constructor(private http: HttpClient) {}

  async list(agentId: string, options?: {
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<KnowledgeEntry>> {
    return this.http.get(`/api/knowledge`, {
      agentId,
      ...options,
    } as Record<string, string | number>);
  }

  async get(entryId: string): Promise<{ entry: KnowledgeEntry }> {
    return this.http.get(`/api/knowledge/${entryId}`);
  }

  async upload(agentId: string, data: {
    title: string;
    content: string;
    source?: string;
  }): Promise<{ entry: KnowledgeEntry }> {
    return this.http.post("/api/knowledge/upload", { agentId, ...data });
  }

  async delete(entryId: string): Promise<{ success: boolean }> {
    return this.http.delete(`/api/knowledge/${entryId}`);
  }
}
