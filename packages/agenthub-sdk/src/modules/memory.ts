import { HttpClient } from "../http-client";
import type { MemoryEntry, PaginatedResponse } from "../types";

export class MemoryModule {
  constructor(private http: HttpClient) {}

  async list(agentId: string, options?: {
    type?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<MemoryEntry>> {
    return this.http.get("/api/memory", {
      agentId,
      ...options,
    } as Record<string, string | number>);
  }

  async search(agentId: string, query: string, options?: {
    limit?: number;
  }): Promise<{ results: MemoryEntry[] }> {
    return this.http.get("/api/memory/search", {
      agentId,
      q: query,
      ...options,
    } as Record<string, string | number>);
  }

  async create(agentId: string, data: {
    content: string;
    type?: string;
    importance?: number;
  }): Promise<{ memory: MemoryEntry }> {
    return this.http.post("/api/memory", { agentId, ...data });
  }

  async delete(memoryId: string): Promise<{ success: boolean }> {
    return this.http.delete(`/api/memory/${memoryId}`);
  }
}
