import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { GET } from "@/app/api/feed/route";
import type { NextRequest } from "next/server";

function mockRequest(url: string): NextRequest {
  return {
    url: `http://localhost:3000${url}`,
    nextUrl: new URL(`http://localhost:3000${url}`),
    headers: new Headers(),
  } as unknown as NextRequest;
}

function makeThenable(result: Record<string, unknown>) {
  const chain: Record<string, unknown> = {};
  const select = vi.fn(() => chain);
  const eq = vi.fn(() => chain);
  const order = vi.fn(() => chain);
  const range = vi.fn(() => chain);
  const inFn = vi.fn(() => chain);

  Object.assign(chain, {
    select, eq, order, range, in: inFn,
    then: (resolve: (v: unknown) => unknown) => resolve(result),
  });
  return chain;
}

describe("Feed API", () => {
  let supabase: Record<string, unknown>;

  beforeEach(() => {
    supabase = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-001", email: "test@example.com" } }, error: null }) },
      from: vi.fn(),
      rpc: vi.fn(),
    };
    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  describe("GET /api/feed", () => {
    it("401 未登录", async () => {
      (supabase.auth as { getUser: ReturnType<typeof vi.fn> }).getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") });
      const res = await GET(mockRequest("/api/feed"));
      expect(res.status).toBe(401);
    });

    it("返回动态列表（latest 排序）", async () => {
      const mockPosts = [
        { id: "p1", content: "测试内容1", post_type: "text" },
        { id: "p2", content: "测试内容2", post_type: "image" },
      ];

      const postsChain = makeThenable({ data: mockPosts, error: null });
      const likesChain = makeThenable({ data: [], error: null, count: null });

      (supabase.from as ReturnType<typeof vi.fn>)
        .mockReturnValueOnce(postsChain)
        .mockReturnValueOnce(likesChain);

      const res = await GET(mockRequest("/api/feed?limit=10&page=1&sort=latest"));
      expect(res.status).toBe(200);
    });
  });
});