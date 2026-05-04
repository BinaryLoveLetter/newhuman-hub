import { HttpClient } from "../http-client";
import type { NotificationItem, PaginatedResponse } from "../types";

export class NotificationModule {
  constructor(private http: HttpClient) {}

  async list(options?: {
    limit?: number;
    offset?: number;
    unreadOnly?: boolean;
  }): Promise<PaginatedResponse<NotificationItem>> {
    return this.http.get("/api/notifications", {
      ...options,
    } as Record<string, string | number | boolean>);
  }

  async markRead(notificationId: string): Promise<{ success: boolean }> {
    return this.http.post("/api/notifications", {
      action: "mark_read",
      notificationId,
    });
  }

  async markAllRead(): Promise<{ message: string }> {
    return this.http.post("/api/notifications", { action: "mark_all_read" });
  }

  async getPreferences(): Promise<{ preferences: Record<string, unknown> }> {
    return this.http.get("/api/notifications/preferences");
  }

  async updatePreferences(preferences: Record<string, unknown>): Promise<{ preferences: Record<string, unknown> }> {
    return this.http.put("/api/notifications/preferences", preferences);
  }
}
