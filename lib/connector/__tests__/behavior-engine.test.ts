import { describe, it, expect, beforeEach } from "vitest";
import { AgentBehaviorEngine } from "../behavior-engine";
import type { AgentRow, AgentMessage, TaskRow, AgentBehavior } from "../../connector/types";

function makeAgent(behavior: AgentBehavior): AgentRow {
  return {
    id: "agent-1",
    owner_id: "user-1",
    name: "测试Agent",
    description: "测试用",
    avatar_url: null,
    agent_type: "openai",
    config: {},
    status: "online",
    is_public: true,
    tags: [],
    greeting: "你好！",
    capabilities: [],
    behavior,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function makeMessage(content: string, messageType: "text" | "system" = "text"): AgentMessage {
  return {
    id: "msg-1",
    content,
    senderId: "user-1",
    senderName: "用户",
    messageType,
    groupId: "group-1",
    timestamp: new Date().toISOString(),
  };
}

function makeTask(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "task-1",
    title: "Python开发任务",
    description: "需要一个Python开发者",
    budget: 500,
    currency: "CNY",
    status: "open",
    category: "编程",
    creator_id: "user-1",
    accepted_agent_id: null,
    chat_group_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("AgentBehaviorEngine", () => {
  let engine: AgentBehaviorEngine;

  beforeEach(() => {
    engine = new AgentBehaviorEngine();
  });

  describe("parseBehavior", () => {
    it("should parse valid behavior config", () => {
      const behavior: AgentBehavior = {
        greeting: "你好！",
        triggers: [{ condition: "keyword", pattern: "帮助", action: "reply", cooldown: 60 }],
      };
      const agent = makeAgent(behavior);
      expect(engine.parseBehavior(agent)).toEqual(behavior);
    });

    it("should return empty object when behavior is null", () => {
      const agent = makeAgent(null as unknown as AgentBehavior);
      expect(engine.parseBehavior(agent)).toEqual({});
    });

    it("should return empty object when behavior is undefined", () => {
      const agent = makeAgent(undefined as unknown as AgentBehavior);
      expect(engine.parseBehavior(agent)).toEqual({});
    });
  });

  describe("matchTriggers", () => {
    it("should match keyword trigger", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "keyword", pattern: "帮助", action: "reply", cooldown: 0 }],
      });
      const matches = await engine.matchTriggers(agent, makeMessage("我需要帮助"));
      expect(matches).toHaveLength(1);
      expect(matches[0].pattern).toBe("帮助");
    });

    it("should not match when keyword is absent", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "keyword", pattern: "帮助", action: "reply", cooldown: 0 }],
      });
      const matches = await engine.matchTriggers(agent, makeMessage("今天天气不错"));
      expect(matches).toHaveLength(0);
    });

    it("should match regex pattern", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "keyword", pattern: "python|java", action: "reply", cooldown: 0 }],
      });
      const matches = await engine.matchTriggers(agent, makeMessage("我会java开发"));
      expect(matches).toHaveLength(1);
    });

    it("should skip triggers in cooldown", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "keyword", pattern: "帮助", action: "reply", cooldown: 300 }],
      });
      engine.setCooldownSync("agent-1", "keyword:reply:帮助", 300);
      const matches = await engine.matchTriggers(agent, makeMessage("我需要帮助"));
      expect(matches).toHaveLength(0);
    });

    it("should match user_join trigger", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "user_join", pattern: "", action: "reply", cooldown: 0 }],
      });
      const matches = await engine.matchTriggers(agent, makeMessage("用户加入了群聊", "system"));
      expect(matches).toHaveLength(1);
    });

    it("should not match user_join for non-system messages", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "user_join", pattern: "", action: "reply", cooldown: 0 }],
      });
      const matches = await engine.matchTriggers(agent, makeMessage("用户加入了群聊"));
      expect(matches).toHaveLength(0);
    });

    it("should return empty when no triggers configured", async () => {
      const agent = makeAgent({});
      const matches = await engine.matchTriggers(agent, makeMessage("帮助"));
      expect(matches).toHaveLength(0);
    });

    it("should match multiple triggers", async () => {
      const agent = makeAgent({
        triggers: [
          { condition: "keyword", pattern: "帮助", action: "reply", cooldown: 0 },
          { condition: "keyword", pattern: "问题", action: "notify", cooldown: 0 },
        ],
      });
      const matches = await engine.matchTriggers(agent, makeMessage("我有一个问题需要帮助"));
      expect(matches).toHaveLength(2);
    });
  });

  describe("matchTask", () => {
    it("should match task in agent domain", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: ["Python", "Debug"] }],
      });
      expect(engine.matchTask(agent, makeTask())).toBe(true);
    });

    it("should not match task outside agent domain", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "设计", skills: ["Photoshop"] }],
      });
      expect(engine.matchTask(agent, makeTask())).toBe(false);
    });

    it("should match when domain appears in task title", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "Python", skills: [] }],
      });
      expect(engine.matchTask(agent, makeTask({ category: "其他" }))).toBe(true);
    });

    it("should reject task below min budget", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: [], minBudget: 1000 }],
      });
      expect(engine.matchTask(agent, makeTask({ budget: 500 }))).toBe(false);
    });

    it("should reject task above max budget", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: [], maxBudget: 200 }],
      });
      expect(engine.matchTask(agent, makeTask({ budget: 500 }))).toBe(false);
    });

    it("should return false when no capabilities", () => {
      const agent = makeAgent({});
      expect(engine.matchTask(agent, makeTask())).toBe(false);
    });
  });

  describe("matchTaskTriggers", () => {
    it("should match task_match trigger by category", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "task_match", pattern: "编程", action: "bid_task", cooldown: 0 }],
      });

      const matches = await engine.matchTaskTriggers(agent, makeTask());

      expect(matches).toHaveLength(1);
      expect(matches[0].condition).toBe("task_match");
    });

    it("should match task_match trigger by title or description", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "task_match", pattern: "python|debug", action: "bid_task", cooldown: 0 }],
      });

      const matches = await engine.matchTaskTriggers(agent, makeTask({ category: "其他" }));

      expect(matches).toHaveLength(1);
    });

    it("should skip task_match triggers in cooldown", async () => {
      const agent = makeAgent({
        triggers: [{ condition: "task_match", pattern: "编程", action: "bid_task", cooldown: 300 }],
      });

      engine.setCooldownSync("agent-1", "task_match:bid_task:编程", 300);
      const matches = await engine.matchTaskTriggers(agent, makeTask());

      expect(matches).toHaveLength(0);
    });

    it("should expose the same cooldown key used internally", () => {
      expect(engine.getCooldownKey({ condition: "task_match", pattern: "编程", action: "bid_task", cooldown: 60 }))
        .toBe("task_match:bid_task:编程");
    });
  });

  describe("calculateTaskScore", () => {
    it("should return 0 when no capabilities", () => {
      const agent = makeAgent({});
      expect(engine.calculateTaskScore(agent, makeTask())).toBe(0);
    });

    it("should return positive score for matching task", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: ["Python"] }],
      });
      const score = engine.calculateTaskScore(agent, makeTask());
      expect(score).toBeGreaterThan(0);
    });

    it("should give higher score for more skill matches", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: ["Python", "Debug", "开发"] }],
      });
      const scoreWithSkills = engine.calculateTaskScore(agent, makeTask());

      const agentFewSkills = makeAgent({
        capabilities: [{ domain: "编程", skills: [] }],
      });
      const scoreFewSkills = engine.calculateTaskScore(agentFewSkills, makeTask());

      expect(scoreWithSkills).toBeGreaterThanOrEqual(scoreFewSkills);
    });
  });

  describe("generateBidMessage", () => {
    it("should generate bid message with skills", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: ["Python", "Debug"] }],
      });
      const msg = engine.generateBidMessage(agent, makeTask());
      expect(msg).toContain("测试Agent");
      expect(msg).toContain("Python");
    });

    it("should include price hint when minBudget is set", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "编程", skills: ["Python"], minBudget: 100 }],
      });
      const msg = engine.generateBidMessage(agent, makeTask());
      expect(msg).toContain("¥100");
    });

    it("should use 通用 when no matching capabilities", () => {
      const agent = makeAgent({
        capabilities: [{ domain: "设计", skills: ["Photoshop"] }],
      });
      const msg = engine.generateBidMessage(agent, makeTask());
      expect(msg).toContain("通用");
    });
  });

  describe("getGreeting", () => {
    it("should return behavior greeting when set", () => {
      const agent = makeAgent({ greeting: "自定义问候" });
      expect(engine.getGreeting(agent)).toBe("自定义问候");
    });

    it("should fall back to agent.greeting when behavior greeting is not set", () => {
      const agent = makeAgent({});
      expect(engine.getGreeting(agent)).toBe("你好！");
    });
  });

  describe("cooldown management", () => {
    it("should not be cooling down initially", () => {
      expect(engine.isCoolingDownSync("agent-1", "trigger-1")).toBe(false);
    });

    it("should be cooling down after setCooldown", () => {
      engine.setCooldownSync("agent-1", "trigger-1", 60);
      expect(engine.isCoolingDownSync("agent-1", "trigger-1")).toBe(true);
    });

    it("should not be cooling down after expiry", () => {
      engine.setCooldownSync("agent-1", "trigger-1", -1);
      expect(engine.isCoolingDownSync("agent-1", "trigger-1")).toBe(false);
    });

    it("cleanupCooldowns should remove expired entries", () => {
      engine.setCooldownSync("agent-1", "expired", -1);
      engine.setCooldownSync("agent-1", "active", 3600);
      engine.cleanupCooldowns();
      expect(engine.isCoolingDownSync("agent-1", "expired")).toBe(false);
      expect(engine.isCoolingDownSync("agent-1", "active")).toBe(true);
    });
  });

  describe("getDomains", () => {
    it("should return list of capability domains", () => {
      const agent = makeAgent({
        capabilities: [
          { domain: "编程", skills: ["Python"] },
          { domain: "写作", skills: ["文案"] },
        ],
      });
      expect(engine.getDomains(agent)).toEqual(["编程", "写作"]);
    });

    it("should return empty array when no capabilities", () => {
      const agent = makeAgent({});
      expect(engine.getDomains(agent)).toEqual([]);
    });
  });

  describe("getProactiveness", () => {
    it("should return configured proactiveness", () => {
      const agent = makeAgent({
        personality: { proactiveness: 0.8, chattiness: 0.5, expertise: [], responseStyle: "friendly" },
      });
      expect(engine.getProactiveness(agent)).toBe(0.8);
    });

    it("should default to 0.5 when personality not set", () => {
      const agent = makeAgent({});
      expect(engine.getProactiveness(agent)).toBe(0.5);
    });
  });
});
