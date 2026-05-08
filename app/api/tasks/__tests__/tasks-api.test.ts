import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { GET } from "@/app/api/tasks/list/route";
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

  Object.assign(chain, {
    select, eq, order, range,
    then: (resolve: (v: unknown) => unknown) => resolve(result),
  });
  return chain;
}

describe("Tasks API", () => {
  let supabase: Record<string, unknown>;

  beforeEach(() => {
    supabase = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-001", email: "test@example.com" } }, error: null }) },
      from: vi.fn(),
      rpc: vi.fn(),
    };
    vi.mocked(createClient).mockResolvedValue(supabase as never);
  });

  describe("GET /api/tasks/list", () => {
    it("401 未登录用户", async () => {
      (supabase.auth as { getUser: ReturnType<typeof vi.fn> }).getUser.mockResolvedValue({ data: { user: null }, error: new Error("no session") });
      const res = await GET(mockRequest("/api/tasks/list"));
      expect(res.status).toBe(401);
    });

    it("返回任务列表", async () => {
      const mockTasks = [
        { id: "t1", title: "任务1", status: "open", category: "general", budget: 100, creator_id: "u1", created_at: "2026-01-01T00:00:00Z", completed_at: null, description: "测试" },
        { id: "t2", title: "任务2", status: "in_progress", category: "coding", budget: 200, creator_id: "u2", created_at: "2026-01-02T00:00:00Z", completed_at: null, description: "测试2" },
      ];

      const chain = makeThenable({ data: mockTasks, error: null, count: 2 });
      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);

      const res = await GET(mockRequest("/api/tasks/list"));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(body.tasks).toHaveLength(2);
      expect(body.pagination).toBeDefined();
      expect(body.pagination.page).toBe(1);
      expect(body.pagination.pageSize).toBe(20);
      expect(body.pagination.total).toBe(2);
    });

    it("支持分页参数", async () => {
      const chain = makeThenable({ data: [], error: null, count: 100 });
      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);

      const res = await GET(mockRequest("/api/tasks/list?page=2&pageSize=5"));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(body.pagination.page).toBe(2);
      expect(body.pagination.pageSize).toBe(5);
    });

    it("按状态筛选任务", async () => {
      const mockTasks = [
        { id: "t3", title: "开放任务", status: "open", category: "design", budget: 50, creator_id: "u3", created_at: "2026-01-03T00:00:00Z", completed_at: null, description: "开放" },
      ];

      const chain = makeThenable({ data: mockTasks, error: null, count: 1 });
      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);

      const res = await GET(mockRequest("/api/tasks/list?status=open"));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(body.tasks).toHaveLength(1);
      expect(body.tasks[0].status).toBe("open");
    });
  });
});