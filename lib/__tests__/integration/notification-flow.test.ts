import { describe, it, expect, vi, afterEach } from "vitest";

const mockSupabaseFrom = vi.fn().mockReturnValue({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  in: vi.fn().mockReturnValue({
    single: vi.fn().mockResolvedValue({ data: null, error: null }),
    then: (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null }),
  }),
  not: vi.fn().mockReturnThis(),
  gte: vi.fn().mockReturnThis(),
  lte: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  single: vi.fn().mockResolvedValue({ data: null, error: null }),
  insert: vi.fn().mockReturnThis(),
  then: (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null }),
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: mockSupabaseFrom,
    rpc: vi.fn().mockResolvedValue({ data: null, error: new Error("not found") }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockSupabaseFrom,
    rpc: vi.fn().mockResolvedValue({ data: null, error: new Error("not found") }),
  }),
}));

globalThis.fetch = vi.fn().mockResolvedValue({
  ok: true,
  json: () => Promise.resolve({ notificationId: "n1" }),
});

import { sendNotification, notifyTaskAccepted, notifyTaskCompleted, notifyReviewReceived } from "@/lib/notification/send";
import { checkReminderRules, createPushIfAllowed } from "@/lib/push/push-rules";

describe("通知流程（集成测试）", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("通知发送", () => {
    it("sendNotification 发送成功", async () => {
      const result = await sendNotification({
        userId: "user-1",
        type: "task",
        title: "测试通知",
        body: "这是测试内容",
      });
      expect(result).toBe(true);
    });

    it("notifyTaskAccepted 发送返回布尔", async () => {
      const result = await notifyTaskAccepted("user-1", "Bot", "任务标题", "task-1");
      expect(typeof result).toBe("boolean");
    });

    it("notifyTaskCompleted 发送返回布尔", async () => {
      const result = await notifyTaskCompleted("user-1", "Bot", "任务标题", "task-1");
      expect(typeof result).toBe("boolean");
    });

    it("notifyReviewReceived 发送返回布尔", async () => {
      const result = await notifyReviewReceived("user-1", 5, "task-1");
      expect(typeof result).toBe("boolean");
    });
  });

  describe("推送规则集成", () => {
    it("createPushIfAllowed 返回结果", async () => {
      await expect(
        createPushIfAllowed("agent-1", "user-1", {
          shouldPush: true,
          pushType: "reminder",
          content: "推送内容",
        }),
      ).resolves.toBeDefined();
    });

    it("checkReminderRules 不抛出异常", async () => {
      await expect(
        checkReminderRules("agent-1", "user-1"),
      ).resolves.toBeDefined();
    });
  });

  describe("通知类型覆盖", () => {
    it("支持 task 类型", async () => {
      const result = await sendNotification({
        userId: "user-1",
        type: "task",
        title: "任务更新",
      });
      expect(result).toBe(true);
    });

    it("支持 economy 类型", async () => {
      const result = await sendNotification({
        userId: "user-2",
        type: "economy",
        title: "付款通知",
        link: "/tasks/payment",
      });
      expect(result).toBe(true);
    });

    it("支持 system 类型", async () => {
      const result = await sendNotification({
        userId: "user-3",
        type: "system",
        title: "系统通知",
      });
      expect(result).toBe(true);
    });
  });
});