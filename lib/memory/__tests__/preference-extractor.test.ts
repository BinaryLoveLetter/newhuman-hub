import { describe, it, expect } from "vitest";
import { extractUserPreferences, detectRememberCommand } from "../preference-extractor";

describe("extractUserPreferences", () => {
  it("should extract language preference", () => {
    const prefs = extractUserPreferences("我喜欢 TypeScript");
    expect(prefs.length).toBeGreaterThan(0);
    expect(prefs[0].content).toContain("TypeScript");
    expect(prefs[0].confidence).toBe(0.9);
  });

  it("should extract dislike", () => {
    const prefs = extractUserPreferences("我不用 Java");
    expect(prefs.length).toBeGreaterThan(0);
    expect(prefs[0].content).toContain("不喜欢使用 Java");
  });

  it("should extract code style preference", () => {
    const prefs = extractUserPreferences("给我简洁的代码");
    expect(prefs.length).toBeGreaterThan(0);
    expect(prefs[0].content).toContain("简洁代码风格");
  });

  it("should extract project tech stack", () => {
    const prefs = extractUserPreferences("我的项目使用 React");
    expect(prefs.length).toBeGreaterThan(0);
    expect(prefs[0].content).toContain("React");
  });

  it("should extract experience level", () => {
    const prefs = extractUserPreferences("我是新手");
    expect(prefs.length).toBeGreaterThan(0);
    expect(prefs[0].content).toContain("新手");
  });

  it("should return empty for no preferences", () => {
    const prefs = extractUserPreferences("今天天气怎么样");
    expect(prefs.length).toBe(0);
  });

  it("should extract multiple preferences", () => {
    const prefs = extractUserPreferences("我喜欢 Python，我不用 PHP");
    expect(prefs.length).toBeGreaterThanOrEqual(2);
  });
});

describe("detectRememberCommand", () => {
  it("should detect Chinese remember command", () => {
    const result = detectRememberCommand("记住：我喜欢 TypeScript");
    expect(result).toBe("我喜欢 TypeScript");
  });

  it("should detect 记得 command", () => {
    const result = detectRememberCommand("记得：项目用 pnpm");
    expect(result).toBe("项目用 pnpm");
  });

  it("should detect English remember command", () => {
    const result = detectRememberCommand("remember: I prefer dark mode");
    expect(result).toBe("I prefer dark mode");
  });

  it("should detect future commitment", () => {
    const result = detectRememberCommand("以后都要用 TypeScript");
    expect(result).toBe("要用 TypeScript");
  });

  it("should detect 别忘了 command", () => {
    const result = detectRememberCommand("别忘了提交代码");
    expect(result).toBe("提交代码");
  });

  it("should return null for non-remember messages", () => {
    const result = detectRememberCommand("帮我写个函数");
    expect(result).toBeNull();
  });

  it("should return null for empty message", () => {
    const result = detectRememberCommand("");
    expect(result).toBeNull();
  });
});
