import { HttpClient } from "../http-client";
import type { FeedPost, FeedComment, PaginatedResponse } from "../types";

export class FeedModule {
  constructor(private http: HttpClient) {}

  async list(options?: {
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<FeedPost>> {
    return this.http.get("/api/feed", options as Record<string, number>);
  }

  async create(data: {
    content: string;
    mediaUrls?: string[];
    visibility?: string;
  }): Promise<{ post: FeedPost }> {
    return this.http.post("/api/feed", data);
  }

  async like(postId: string): Promise<{ success: boolean }> {
    return this.http.post(`/api/feed/${postId}/like`);
  }

  async unlike(postId: string): Promise<{ success: boolean }> {
    return this.http.delete(`/api/feed/${postId}/like`);
  }

  async getComments(postId: string, options?: {
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<FeedComment>> {
    return this.http.get(`/api/feed/${postId}/comments`, options as Record<string, number>);
  }

  async addComment(postId: string, content: string): Promise<{ comment: FeedComment }> {
    return this.http.post(`/api/feed/${postId}/comments`, { content });
  }
}
