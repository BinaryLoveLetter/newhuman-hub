import { HttpClient } from "../http-client";
import type { StoreAgent, PaginatedResponse } from "../types";

export class StoreModule {
  constructor(private http: HttpClient) {}

  async list(options?: {
    search?: string;
    category?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<StoreAgent>> {
    return this.http.get("/api/store/list", options as Record<string, string | number>);
  }

  async submit(agentId: string): Promise<{ success: boolean }> {
    return this.http.post("/api/store/submit", { agentId });
  }

  async deploy(agentId: string): Promise<{ success: boolean }> {
    return this.http.post("/api/store/deploy", { agentId });
  }

  async review(agentId: string, data: {
    rating: number;
    comment: string;
  }): Promise<{ success: boolean }> {
    return this.http.post("/api/store/review", { agentId, ...data });
  }
}
