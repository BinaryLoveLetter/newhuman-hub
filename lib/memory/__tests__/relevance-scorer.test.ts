import { describe, it, expect } from "vitest";
import { scoreMessageRelevance } from "../relevance-scorer";

describe("scoreMessageRelevance", () => {
  it("should not store agent replies", () => {
    const result = scoreMessageRelevance("Hello", "agent");
    expect(result.shouldStore).toBe(false);
    expect(result.reason).toBe("agent_reply");
  });

  it("should not store trivial messages", () => {
    expect(scoreMessageRelevance("你好", "user").shouldStore).toBe(false);
    expect(scoreMessageRelevance("谢谢", "user").shouldStore).toBe(false);
    expect(scoreMessageRelevance("ok", "user").shouldStore).toBe(false);
    expect(scoreMessageRelevance("好的", "user").shouldStore).toBe(false);
  });

  it("should detect explicit preferences as long_term", () => {
    const result = scoreMessageRelevance("我喜欢用 TypeScript", "user");
    expect(result.shouldStore).toBe(true);
    expect(result.memoryType).toBe("long_term");
    expect(result.importance).toBe(0.9);
    expect(result.reason).toBe("explicit_preference");
  });

  it("should detect dislikes as long_term", () => {
    const result = scoreMessageRelevance("我讨厌 Java", "user");
    expect(result.shouldStore).toBe(true);
    expect(result.memoryType).toBe("long_term");
  });

  it("should detect group decisions as short_term", () => {
    const result = scoreMessageRelevance("我们决定统一用 pnpm", "user");
    expect(result.shouldStore).toBe(true);
    expect(result.memoryType).toBe("short_term");
    expect(result.importance).toBe(0.7);
    expect(result.reason).toBe("group_decision");
  });

  it("should detect tech context as short_term", () => {
    const result = scoreMessageRelevance("项目使用 Next.js 15", "user");
    expect(result.shouldStore).toBe(true);
    expect(result.memoryType).toBe("short_term");
    expect(result.importance).toBe(0.6);
    expect(result.reason).toBe("tech_context");
  });

  it("should not store general Q&A", () => {
    const result = scoreMessageRelevance("什么是闭包？", "user");
    expect(result.shouldStore).toBe(false);
    expect(result.reason).toBe("general_qa");
  });

  it("should handle empty messages", () => {
    const result = scoreMessageRelevance("", "user");
    expect(result.shouldStore).toBe(false);
  });

  it("should detect preference with style", () => {
    const result = scoreMessageRelevance("我的风格是简洁", "user");
    expect(result.shouldStore).toBe(true);
    expect(result.memoryType).toBe("long_term");
  });

  it("should detect future commitments", () => {
    const result = scoreMessageRelevance("以后都用 TypeScript", "user");
    expect(result.shouldStore).toBe(true);
    expect(result.memoryType).toBe("short_term");
  });
});
