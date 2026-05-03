import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

import { createClient } from "@/lib/supabase/server";
import { checkReminderRules, checkProactiveChatRules, checkDailyReportRules, createPushIfAllowed } from "../push-rules";

describe("PushRules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("checkReminderRules", () => {
    it("should return reminder when tasks are approaching deadline", async () => {
      const futureDeadline = new Date(Date.now() + 1800000).toISOString();
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        not: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        lte: vi.fn().mockReturnValue({
          data: [{ id: "t1", title: "紧急任务", deadline: futureDeadline }],
        }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkReminderRules("agent-1", "user-1");
      expect(result).not.toBeNull();
      expect(result!.pushType).toBe("reminder");
      expect(result!.content).toContain("紧急任务");
    });

    it("should return null when no approaching tasks", async () => {
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        not: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        lte: vi.fn().mockReturnValue({ data: [] }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkReminderRules("agent-1", "user-1");
      expect(result).toBeNull();
    });
  });

  describe("checkProactiveChatRules", () => {
    it("should return proactive_chat when user followed 1-2 hours ago", async () => {
      const followedAt = new Date(Date.now() - 5400000).toISOString();
      const followChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockReturnValue({ data: { created_at: followedAt } }),
      };
      const agentChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockReturnValue({ data: { name: "助手" } }),
      };
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === "agent_follows") return followChain;
          if (table === "agents") return agentChain;
          return followChain;
        }),
      } as never);

      const result = await checkProactiveChatRules("agent-1", "user-1");
      expect(result).not.toBeNull();
      expect(result!.pushType).toBe("proactive_chat");
    });

    it("should return null when user has not followed", async () => {
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockReturnValue({ data: null }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkProactiveChatRules("agent-1", "user-1");
      expect(result).toBeNull();
    });

    it("should return null when followed too recently (<1h)", async () => {
      const followedAt = new Date(Date.now() - 1800000).toISOString();
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockReturnValue({ data: { created_at: followedAt } }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkProactiveChatRules("agent-1", "user-1");
      expect(result).toBeNull();
    });

    it("should return null when followed too long ago (>2h)", async () => {
      const followedAt = new Date(Date.now() - 10800000).toISOString();
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockReturnValue({ data: { created_at: followedAt } }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkProactiveChatRules("agent-1", "user-1");
      expect(result).toBeNull();
    });
  });

  describe("checkDailyReportRules", () => {
    it("should return daily_report when tasks completed today", async () => {
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnValue({ count: 5 }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkDailyReportRules("agent-1");
      expect(result).not.toBeNull();
      expect(result!.pushType).toBe("daily_report");
      expect(result!.content).toContain("5");
      expect(result!.scheduledAt).toBeDefined();
    });

    it("should return null when no tasks today", async () => {
      const chain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnValue({ count: 0 }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(chain) } as never);

      const result = await checkDailyReportRules("agent-1");
      expect(result).toBeNull();
    });
  });

  describe("createPushIfAllowed", () => {
    it("should create push when config allows", async () => {
      const configChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockReturnValue({
          data: { enabled: true, push_types: ["reminder"] },
        }),
      };
      const insertChain = {
        insert: vi.fn().mockReturnValue({ error: null }),
      };
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === "agent_push_config") return configChain;
          if (table === "agent_push_queue") return insertChain;
          return configChain;
        }),
      } as never);

      const result = await createPushIfAllowed("agent-1", "user-1", {
        shouldPush: true,
        pushType: "reminder",
        content: "提醒内容",
      });
      expect(result).toBe(true);
    });

    it("should reject push when config is disabled", async () => {
      const configChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockReturnValue({
          data: { enabled: false, push_types: ["reminder"] },
        }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(configChain) } as never);

      const result = await createPushIfAllowed("agent-1", "user-1", {
        shouldPush: true,
        pushType: "reminder",
        content: "提醒内容",
      });
      expect(result).toBe(false);
    });

    it("should reject push when push type not in allowed list", async () => {
      const configChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockReturnValue({
          data: { enabled: true, push_types: ["daily_report"] },
        }),
      };
      vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(configChain) } as never);

      const result = await createPushIfAllowed("agent-1", "user-1", {
        shouldPush: true,
        pushType: "reminder",
        content: "提醒内容",
      });
      expect(result).toBe(false);
    });

    it("should allow push when no config exists (default allow)", async () => {
      const configChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockReturnValue({ data: null }),
      };
      const insertChain = {
        insert: vi.fn().mockReturnValue({ error: null }),
      };
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === "agent_push_config") return configChain;
          if (table === "agent_push_queue") return insertChain;
          return configChain;
        }),
      } as never);

      const result = await createPushIfAllowed("agent-1", "user-1", {
        shouldPush: true,
        pushType: "reminder",
        content: "提醒内容",
      });
      expect(result).toBe(true);
    });
  });
});
