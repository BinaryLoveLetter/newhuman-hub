import { describe, it, expect, vi, beforeEach } from "vitest";
import { createMockSupabase } from "@/lib/__tests__/test-utils";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { GET } from "@/app/api/agents/explore/route";
import type { NextRequest } from "next/server";

function mockRequest(url: string): NextRequest {
  return {
    url: url.startsWith("http") ? url : `http://localhost:3000${url}`,
    nextUrl: new URL(`http://localhost:3000${url}`),
    headers: new Headers(),
  } as unknown as NextRequest;
}

describe("Agents Explore API", () => {
  let supabase: ReturnType<typeof createMockSupabase>;

  beforeEach(() => {
    supabase = createMockSupabase();
    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  describe("GET /api/agents/explore", () => {
    it("401 未登录", async () => {
      supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") } as never);
      const res = await GET(mockRequest("/api/agents/explore"));
      expect(res.status).toBe(401);
    });
  });
});