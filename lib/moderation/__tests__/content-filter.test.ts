import { describe, it, expect } from "vitest";
import { moderateContent, shouldBlockContent, getModerationSummary, invalidateWordCache } from "../content-filter";

const testWords = [
  { word: "fuck", category: "profanity", severity: "high", action: "block", replacement: "***" },
  { word: "shit", category: "profanity", severity: "medium", action: "replace", replacement: "****" },
  { word: "damn", category: "profanity", severity: "low", action: "replace", replacement: "***" },
  { word: "idiot", category: "profanity", severity: "low", action: "flag", replacement: "***" },
  { word: "暴力", category: "violence", severity: "high", action: "block", replacement: "***" },
  { word: "赌博", category: "fraud", severity: "high", action: "block", replacement: "***" },
];

describe("moderateContent", () => {
  it("should pass clean content", () => {
    const result = moderateContent("Hello, how are you?", testWords);
    expect(result.isClean).toBe(true);
    expect(result.action).toBe("pass");
    expect(result.filteredContent).toBe("Hello, how are you?");
    expect(result.matchedWords).toEqual([]);
  });

  it("should block content with high severity block words", () => {
    const result = moderateContent("What the fuck!", testWords);
    expect(result.isClean).toBe(false);
    expect(result.action).toBe("block");
    expect(result.matchedWords).toContain("fuck");
  });

  it("should replace content with replace action words", () => {
    const result = moderateContent("This is shit", testWords);
    expect(result.isClean).toBe(false);
    expect(result.action).toBe("replace");
    expect(result.filteredContent).toBe("This is ****");
    expect(result.matchedWords).toContain("shit");
  });

  it("should flag content with flag action words", () => {
    const result = moderateContent("You are an idiot", testWords);
    expect(result.isClean).toBe(false);
    expect(result.action).toBe("flag");
    expect(result.matchedWords).toContain("idiot");
  });

  it("should handle case-insensitive matching", () => {
    const result = moderateContent("FUCK this!", testWords);
    expect(result.isClean).toBe(false);
    expect(result.action).toBe("block");
    expect(result.matchedWords).toContain("fuck");
  });

  it("should handle Chinese words", () => {
    const result = moderateContent("这是暴力内容", testWords);
    expect(result.isClean).toBe(false);
    expect(result.action).toBe("block");
    expect(result.matchedWords).toContain("暴力");
  });

  it("should handle multiple matches", () => {
    const result = moderateContent("fuck this shit", testWords);
    expect(result.isClean).toBe(false);
    expect(result.action).toBe("block");
    expect(result.matchedWords.length).toBeGreaterThanOrEqual(2);
  });

  it("should handle empty content", () => {
    const result = moderateContent("", testWords);
    expect(result.isClean).toBe(true);
    expect(result.action).toBe("pass");
  });

  it("should handle empty word list", () => {
    const result = moderateContent("Hello world", []);
    expect(result.isClean).toBe(true);
    expect(result.action).toBe("pass");
  });

  it("should calculate max severity correctly", () => {
    const result = moderateContent("damn this shit", testWords);
    expect(result.maxSeverity).toBe("medium");
  });
});

describe("shouldBlockContent", () => {
  it("should return true for blocked content", () => {
    const result = moderateContent("fuck you", testWords);
    expect(shouldBlockContent(result)).toBe(true);
  });

  it("should return false for clean content", () => {
    const result = moderateContent("Hello world", testWords);
    expect(shouldBlockContent(result)).toBe(false);
  });

  it("should return false for flagged content", () => {
    const result = moderateContent("idiot", testWords);
    expect(shouldBlockContent(result)).toBe(false);
  });
});

describe("getModerationSummary", () => {
  it("should return pass summary for clean content", () => {
    const result = moderateContent("Hello", testWords);
    const summary = getModerationSummary(result);
    expect(summary).toContain("通过审核");
  });

  it("should return details for flagged content", () => {
    const result = moderateContent("idiot", testWords);
    const summary = getModerationSummary(result);
    expect(summary).toContain("敏感词");
    expect(summary).toContain("flag");
  });
});

describe("invalidateWordCache", () => {
  it("should not throw", () => {
    expect(() => invalidateWordCache()).not.toThrow();
  });
});
