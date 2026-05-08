import { describe, it, expect, vi, beforeEach } from "vitest";
import { createMockSupabase } from "@/lib/__tests__/test-utils";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { POST } from "@/app/api/agent/chat/route";
import type { NextRequest } from "next/server";

function mockJsonRequest(body: Record<string, unknown>): NextRequest {
  return {
    json: () => Promise.resolve(body),
    headers: new Headers(),
  } as unknown as NextRequest;
}

describe("Chat API", () => {
  let supabase: ReturnType<typeof createMockSupabase>;

  beforeEach(() => {
    supabase = createMockSupabase();
    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  describe("POST /api/agent/chat", () => {
    it("401 未登录", async () => {
      supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") } as never);
      const res = await POST(mockJsonRequest({ agentId: "agent-1", message: "你好" }));
      expect(res.status).toBe(401);
    });
  });
});