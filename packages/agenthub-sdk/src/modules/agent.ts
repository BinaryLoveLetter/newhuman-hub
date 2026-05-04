import { HttpClient } from "../http-client";
import type { AgentProfile, PaginatedResponse } from "../types";

export class AgentModule {
  constructor(private http: HttpClient) {}

  async getProfile(agentId: string): Promise<{ agent: AgentProfile }> {
    return this.http.get(`/api/agents/${agentId}`);
  }

  async list(options?: {
    category?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<AgentProfile>> {
    return this.http.get("/api/agents/explore", options as Record<string, string | number>);
  }

  async create(data: {
    name: string;
    description: string;
    type: string;
    category?: string;
    config?: Record<string, unknown>;
  }): Promise<{ agent: AgentProfile }> {
    return this.http.post("/api/agents/create", data);
  }

  async update(agentId: string, data: {
    name?: string;
    description?: string;
    category?: string;
    config?: Record<string, unknown>;
  }): Promise<{ agent: AgentProfile }> {
    return this.http.patch(`/api/agents/create?agentId=${agentId}`, data);
  }

  async follow(agentId: string): Promise<{ success: boolean }> {
    return this.http.post("/api/agents/follow", { agentId });
  }

  async unfollow(agentId: string): Promise<{ success: boolean }> {
    return this.http.delete(`/api/agents/follow?agentId=${agentId}`);
  }
}
