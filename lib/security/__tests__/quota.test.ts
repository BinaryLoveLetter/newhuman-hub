import { describe, it, expect, vi, beforeEach } from "vitest";
import { QuotaManager } from "../quota";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

import { createClient } from "@/lib/supabase/server";

function mockSupabase(selectData?: unknown, updateError?: { message: string }) {
  const mockFrom = {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: selectData ?? null,
          error: selectData ? undefined : { message: "not found" },
        }),
      }),
    }),
    update: vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({
        error: updateError ?? null,
      }),
    }),
  };
  const mock = { from: vi.fn().mockReturnValue(mockFrom) };
  (createClient as ReturnType<typeof vi.fn>).mockResolvedValue(mock);
  return mockFrom;
}

const FUTURE_RESET = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const PAST_RESET = new Date(Date.now() - 1000).toISOString();

const SAMPLE_QUOTA_ROW = {
  agent_id: "agent-1",
  daily_token_limit: 10000,
  daily_token_used: 5000,
  daily_request_limit: 100,
  daily_request_used: 50,
  max_concurrent_tasks: 5,
  is_listed: true,
  review_status: "approved",
  developer_id: "dev-1",
  reset_at: FUTURE_RESET,
};

describe("QuotaManager", () => {
  let manager: QuotaManager;

  beforeEach(() => {
    vi.clearAllMocks();
    manager = new QuotaManager();
  });

  describe("checkTokenQuota", () => {
    it("should allow when quota is sufficient", async () => {
      mockSupabase(SAMPLE_QUOTA_ROW);
      const result = await manager.checkTokenQuota("agent-1", 100);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(4900);
    });

    it("should deny when quota is insufficient", async () => {
      mockSupabase(SAMPLE_QUOTA_ROW);
      const result = await manager.checkTokenQuota("agent-1", 6000);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("Token 配额不足");
    });

    it("should deny when agent not found", async () => {
      mockSupabase(null);
      const result = await manager.checkTokenQuota("nonexistent", 1);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("配额记录不存在");
    });

    it("should trigger reset when quota is expired", async () => {
      const expiredRow = { ...SAMPLE_QUOTA_ROW, reset_at: PAST_RESET };
      const mockFrom = mockSupabase(expiredRow);
      const _result = await manager.checkTokenQuota("agent-1", 1);
      expect(mockFrom.update).toHaveBeenCalled();
    });
  });

  describe("checkRequestQuota", () => {
    it("should allow when request quota is available", async () => {
      mockSupabase(SAMPLE_QUOTA_ROW);
      const result = await manager.checkRequestQuota("agent-1");
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(49);
    });

    it("should deny when request quota is exhausted", async () => {
      const exhaustedRow = { ...SAMPLE_QUOTA_ROW, daily_request_used: 100 };
      mockSupabase(exhaustedRow);
      const result = await manager.checkRequestQuota("agent-1");
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("请求配额已用尽");
    });
  });

  describe("consumeToken", () => {
    it("should update token usage", async () => {
      const mockFrom = mockSupabase(SAMPLE_QUOTA_ROW);
      await manager.consumeToken("agent-1", 500);
      expect(mockFrom.update).toHaveBeenCalled();
    });

    it("should cap usage at limit", async () => {
      const mockFrom = mockSupabase(SAMPLE_QUOTA_ROW);
      await manager.consumeToken("agent-1", 99999);
      expect(mockFrom.update).toHaveBeenCalled();
    });

    it("should do nothing when agent not found", async () => {
      const mockFrom = mockSupabase(null);
      await manager.consumeToken("nonexistent", 100);
      expect(mockFrom.update).not.toHaveBeenCalled();
    });
  });

  describe("consumeRequest", () => {
    it("should increment request count", async () => {
      const mockFrom = mockSupabase(SAMPLE_QUOTA_ROW);
      await manager.consumeRequest("agent-1");
      expect(mockFrom.update).toHaveBeenCalled();
    });
  });

  describe("resetDailyQuota", () => {
    it("should reset usage to zero", async () => {
      const mockFrom = mockSupabase(null);
      await manager.resetDailyQuota("agent-1");
      expect(mockFrom.update).toHaveBeenCalled();
    });

    it("should log error on failure", async () => {
      mockSupabase(null, { message: "db error" });
      await expect(manager.resetDailyQuota("agent-1")).resolves.toBeUndefined();
    });
  });

  describe("setQuotaLimits", () => {
    it("should update specified limits", async () => {
      const mockFrom = mockSupabase(null);
      await manager.setQuotaLimits("agent-1", {
        dailyTokenLimit: 20000,
        dailyRequestLimit: 200,
      });
      expect(mockFrom.update).toHaveBeenCalled();
    });

    it("should throw on database error", async () => {
      mockSupabase(null, { message: "update failed" });
      await expect(
        manager.setQuotaLimits("agent-1", { dailyTokenLimit: 20000 })
      ).rejects.toThrow("设置配额上限失败");
    });
  });
});
