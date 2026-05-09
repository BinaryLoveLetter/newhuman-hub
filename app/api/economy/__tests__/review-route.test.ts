import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { POST } from "@/app/api/economy/review/route";
import type { NextRequest } from "next/server";

function mockRequest(body: Record<string, unknown>): NextRequest {
  return {
    json: () => Promise.resolve(body),
    headers: new Headers(),
  } as unknown as NextRequest;
}

describe("Economy review API", () => {
  let taskStatus = "completed";
  let existingReview: { id: string } | null = null;

  beforeEach(() => {
    taskStatus = "completed";
    existingReview = null;

    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      },
      from: vi.fn((table: string) => {
        if (table === "tasks") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: {
                id: "task-1",
                creator_id: "user-1",
                accepted_agent_id: "agent-1",
                status: taskStatus,
              },
              error: null,
            }),
          };
        }

        if (table === "task_reviews") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: existingReview, error: null }),
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }

        return {};
      }),
    };

    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  it("rejects reviews for incomplete tasks", async () => {
    taskStatus = "in_progress";

    const res = await POST(mockRequest({
      taskId: "task-1",
      agentId: "agent-1",
      rating: 5,
      comment: "很好",
    }));

    expect(res.status).toBe(400);
  });
});
