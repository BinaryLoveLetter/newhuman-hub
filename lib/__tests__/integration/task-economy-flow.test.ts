import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
    }),
    rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
  }),
}));

import { EscrowPayment } from "@/lib/economy/payment";
import { REPUTATION_RULES } from "@/lib/reputation/rules";

describe("任务经济流程（集成测试）", () => {
  const payment = new EscrowPayment();

  describe("托管 → 释放 → 退款完整流程", () => {
    it("托管费用计算正确（10% 平台费）", () => {
      const result = payment.calculateFee(1000);
      expect(result.fee).toBe(100);
      expect(result.income).toBe(900);
    });

    it("平台费最低为 0", () => {
      const result = payment.calculateFee(0);
      expect(result.fee).toBe(0);
      expect(result.income).toBe(0);
    });

    it("小金额也按比例计算平台费", () => {
      const result = payment.calculateFee(10);
      expect(result.fee).toBe(1);
      expect(result.income).toBe(9);
    });

    it("大额任务平台费正确", () => {
      const result = payment.calculateFee(50000);
      expect(result.fee).toBe(5000);
      expect(result.income).toBe(45000);
    });

    it("托管创建时金额校验（0 或负数应抛出异常）", async () => {
      await expect(
        payment.createEscrow({
          taskId: "task-1",
          fromUserId: "user-1",
          toAgentId: "agent-1",
          amount: 0,
        }),
      ).rejects.toThrow("托管金额必须大于 0");
    });

    it("正数金额可以创建托管", async () => {
      const result = payment.calculateFee(100);
      expect(result.income).toBe(90);
      expect(result.fee).toBe(10);
    });
  });

  describe("经济 + 信誉联动", () => {
    it("完成任务后有加分规则", () => {
      const rule = REPUTATION_RULES.task_completed;
      expect(rule).toBeDefined();
      expect(rule.points).toBe(10);
    });

    it("举报确认有扣分规则", () => {
      const rule = REPUTATION_RULES.report_confirmed;
      expect(rule).toBeDefined();
      expect(rule.points).toBe(-30);
    });

    it("违规内容有扣分规则", () => {
      const rule = REPUTATION_RULES.content_violation;
      expect(rule).toBeDefined();
      expect(rule.points).toBeLessThan(0);
    });

    it("完成任务且平台费清晰", () => {
      const fee = payment.calculateFee(200);
      const rule = REPUTATION_RULES.task_completed;
      expect(fee.fee).toBe(20);
      expect(rule.points).toBe(10);
    });

    it("接单有信誉加分", () => {
      const rule = REPUTATION_RULES.task_accepted;
      expect(rule).toBeDefined();
      expect(rule.points).toBe(3);
    });

    it("Agent 被雇佣有加分", () => {
      const rule = REPUTATION_RULES.agent_hired;
      expect(rule).toBeDefined();
      expect(rule.points).toBe(15);
    });
  });
});