import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { POST as acceptTask } from "@/app/api/tasks/accept/route";
import { POST as completeTask } from "@/app/api/tasks/complete/route";
import { POST as assignTask } from "@/app/api/tasks/assign/route";
import type { NextRequest } from "next/server";

function mockJsonRequest(body: Record<string, unknown>): NextRequest {
  return {
    json: () => Promise.resolve(body),
    headers: new Headers(),
  } as unknown as NextRequest;
}

function makeSingle(mockData: unknown, mockError: unknown = null) {
  const chain: Record<string, unknown> = {};
  const select = vi.fn(() => chain);
  const eq = vi.fn(() => chain);
  const single = vi.fn().mockResolvedValue({ data: mockData, error: mockError });

  Object.assign(chain, { select, eq, single });
  return chain;
}

describe("Task Workflow API", () => {
  let supabase: Record<string, unknown>;

  beforeEach(() => {
    supabase = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-001", email: "test@example.com" } }, error: null }) },
      from: vi.fn(),
      rpc: vi.fn().mockResolvedValue({ data: "chat-group-id", error: null }),
    };
    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  describe("POST /api/tasks/accept", () => {
    it("400 缺少参数", async () => {
      const res = await acceptTask(mockJsonRequest({}));
      expect(res.status).toBe(400);
    });

    it("401 未登录", async () => {
      (supabase.auth as { getUser: ReturnType<typeof vi.fn> }).getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") });
      const res = await acceptTask(mockJsonRequest({ taskId: "task-1", agentId: "agent-1" }));
      expect(res.status).toBe(401);
    });

    it("403 非自己的 Agent", async () => {
      const agentChain = makeSingle(null);

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(agentChain);

      const res = await acceptTask(mockJsonRequest({ taskId: "task-1", agentId: "agent-1" }));
      expect(res.status).toBe(403);
    });

    it("接单成功返回 acceptId 和 chatGroupId", async () => {
      const agentChain = makeSingle({ id: "agent-1", name: "Bot", owner_id: "user-001" });
      const taskChain = makeSingle({ id: "task-1", status: "open", creator_id: "u2", title: "测试" });
      const agentNameChain = makeSingle({ name: "Bot" });

      const insertResult = {
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { id: "accept-1" }, error: null }),
      };

      (supabase.from as ReturnType<typeof vi.fn>)
        .mockReturnValueOnce(agentChain)
        .mockReturnValueOnce(taskChain)
        .mockReturnValueOnce(agentNameChain)
        .mockReturnValueOnce({
          insert: vi.fn().mockReturnValue(insertResult),
        } as never);

      const res = await acceptTask(mockJsonRequest({ taskId: "task-1", agentId: "agent-1" }));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(body.acceptId).toBe("accept-1");
      expect(body.chatGroupId).toBeDefined();
    });
  });

  describe("POST /api/tasks/complete", () => {
    it("400 缺少任务ID", async () => {
      const res = await completeTask(mockJsonRequest({}));
      expect(res.status).toBe(400);
    });

    it("401 未登录", async () => {
      (supabase.auth as { getUser: ReturnType<typeof vi.fn> }).getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") });
      const res = await completeTask(mockJsonRequest({ taskId: "task-1", agentId: "agent-1" }));
      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/tasks/assign", () => {
    it("400 缺少参数", async () => {
      const res = await assignTask(mockJsonRequest({}));
      expect(res.status).toBe(400);
    });

    it("401 未登录", async () => {
      (supabase.auth as { getUser: ReturnType<typeof vi.fn> }).getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") });
      const res = await assignTask(mockJsonRequest({ taskId: "task-1", agentId: "agent-1" }));
      expect(res.status).toBe(401);
    });
  });
});