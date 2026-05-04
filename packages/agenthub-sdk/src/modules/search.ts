import { HttpClient } from "../http-client";
import type { SearchResult } from "../types";

export class SearchModule {
  constructor(private http: HttpClient) {}

  async query(query: string, options?: {
    type?: "agent" | "user" | "group" | "all";
    limit?: number;
  }): Promise<SearchResult> {
    return this.http.get("/api/search", {
      q: query,
      ...options,
    } as Record<string, string | number>);
  }

  async suggestions(query: string, options?: {
    limit?: number;
  }): Promise<{ suggestions: { query: string; count: number }[] }> {
    return this.http.get("/api/search/suggestions", {
      q: query,
      ...options,
    } as Record<string, string | number>);
  }
}
