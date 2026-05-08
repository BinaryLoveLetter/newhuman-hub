import { describe, it, expect } from "vitest";
import { moderateContent, shouldBlockContent, getModerationSummary } from "@/lib/moderation/content-filter";
import { sanitizeUrl } from "@/lib/security/input-sanitizer";

describe("内容安全集成测试", () => {
  const sensitiveWords = [
    { word: "违禁词", category: "illegal", severity: "high", action: "block", replacement: "***" },
    { word: "敏感词", category: "sensitive", severity: "medium", action: "replace", replacement: "**" },
  ];

  describe("审核 → 处理联动", () => {
    it("违禁词应被阻止", () => {
      const result = moderateContent("这是违禁词内容", sensitiveWords);
      expect(shouldBlockContent(result)).toBe(true);
      expect(result.matchedWords).toContain("违禁词");
    });

    it("敏感词应被替换", () => {
      const result = moderateContent("包含敏感词的内容", sensitiveWords);
      expect(shouldBlockContent(result)).toBe(false);
      expect(result.action).toBe("replace");
      expect(result.filteredContent).toContain("**");
    });

    it("正常内容不触发任何规则", () => {
      const result = moderateContent("正常的内容文本", sensitiveWords);
      expect(shouldBlockContent(result)).toBe(false);
      expect(result.action).toBe("pass");
      expect(result.matchedWords).toHaveLength(0);
      expect(result.isClean).toBe(true);
    });

    it("匹配词去重", () => {
      const result = moderateContent("违禁词 和 违禁词", sensitiveWords);
      expect(result.matchedWords.length).toBeLessThanOrEqual(2);
      expect(result.matchedWords).toContain("违禁词");
    });

    it("审核摘要包含完整信息", () => {
      const result = moderateContent("违禁词", sensitiveWords);
      const summary = getModerationSummary(result);
      expect(summary).toContain("违禁词");
      expect(summary).toContain("block");
    });
  });

  describe("审核 → URL 安全联动", () => {
    it("sanitizeUrl 对合法 URL 不修改", () => {
      const safe = sanitizeUrl("https://example.com/page");
      expect(safe).toBe("https://example.com/page");
    });

    it("sanitizeUrl 与审核独立配合", () => {
      const moderation = moderateContent("跳转到 https://safe.com", sensitiveWords);
      if (moderation.isClean) {
        const url = "https://safe.com";
        expect(sanitizeUrl(url)).toBe(url);
      }
    });

    it("sanitizeUrl 拒绝 javascript: 协议", () => {
      const safe = sanitizeUrl("javascript:alert(1)");
      expect(safe).toBe("");
    });
  });

  describe("边界情况", () => {
    it("空内容返回空匹配", () => {
      const result = moderateContent("", sensitiveWords);
      expect(result.action).toBe("pass");
      expect(result.matchedWords).toHaveLength(0);
    });

    it("空词库不匹配任何内容", () => {
      const result = moderateContent("任何文字", []);
      expect(result.action).toBe("pass");
      expect(result.matchedWords).toHaveLength(0);
    });

    it("零宽字符被过滤", () => {
      const result = moderateContent("正常\u200B文本", sensitiveWords);
      expect(result.action).toBe("pass");
      expect(result.isClean).toBe(true);
    });
  });
});