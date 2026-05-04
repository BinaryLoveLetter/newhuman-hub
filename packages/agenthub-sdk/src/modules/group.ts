import { HttpClient } from "../http-client";
import type { GroupInfo, PaginatedResponse } from "../types";

export class GroupModule {
  constructor(private http: HttpClient) {}

  async discover(options?: {
    q?: string;
    category?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<GroupInfo>> {
    return this.http.get("/api/groups/discover", options as Record<string, string | number>);
  }

  async getSettings(groupId: string): Promise<{ settings: Record<string, unknown> }> {
    return this.http.get(`/api/groups/${groupId}/settings`);
  }

  async updateSettings(groupId: string, settings: Record<string, unknown>): Promise<{ success: boolean }> {
    return this.http.patch(`/api/groups/${groupId}/settings`, settings);
  }
}
