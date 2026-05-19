import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { POST } from "@/app/api/agent/behavior/route";
import type { NextRequest } from "next/server";

const AGENT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

function mockRequest(body: Record<string, unknown>): NextRequest {
  return {
    json: () => Promise.resolve(body),
    headers: new Headers(),
  } as unknown as NextRequest;
}

describe("Agent behavior API", () => {
  beforeEach(() => {
    const agent = {
      id: AGENT_ID,
      owner_id: USER_ID,
      name: "测试Agent",
      greeting: "你好！",
      behavior: {
        triggers: [{ condition: "user_join", pattern: "", action: "reply", cooldown: 0 }],
      },
    };

    const agentChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: agent, error: null }),
    };

    const supabase = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: USER_ID } }, error: null }) },
      from: vi.fn().mockReturnValue(agentChain),
    };

    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  it("supports system user_join trigger matching", async () => {
    const res = await POST(mockRequest({
      agentId: AGENT_ID,
      action: "check_triggers",
      message: "用户加入了群聊",
      messageType: "system",
    }));

    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.matchedCount).toBe(1);
    expect(body.matchedTriggers[0].type).toBe("user_join");
  });
});
