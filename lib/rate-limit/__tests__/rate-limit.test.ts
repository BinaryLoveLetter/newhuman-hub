import { describe, it, expect, vi, beforeEach } from "vitest";
import { RATE_LIMIT_RULES, type RateLimitRuleName } from "../config";
import { checkRateLimit, getClientIP } from "../limiter";
import { rateLimitResponse, withRateLimitHeaders } from "../headers";
import { NextResponse } from "next/server";

describe("Rate Limit Config", () => {
  it("should have all required rule properties", () => {
    for (const [name, rule] of Object.entries(RATE_LIMIT_RULES)) {
      expect(rule.key).toBe(name);
      expect(rule.limit).toBeGreaterThan(0);
      expect(rule.window).toMatch(/^\d+ [smhd]$/);
    }
  });

  it("should have global rule with anon limits", () => {
    expect(RATE_LIMIT_RULES.global.limitAnon).toBeDefined();
    expect(RATE_LIMIT_RULES.global.limitAnon!).toBeLessThan(RATE_LIMIT_RULES.global.limit);
  });

  it("should have stricter limits for sensitive operations", () => {
    expect(RATE_LIMIT_RULES.register.limit).toBeLessThanOrEqual(5);
    expect(RATE_LIMIT_RULES.sandbox.limit).toBeLessThanOrEqual(10);
    expect(RATE_LIMIT_RULES.upload.limit).toBeLessThanOrEqual(10);
  });
});

describe("Rate Limit Limiter", () => {
  beforeEach(() => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  });

  it("should pass when Redis is not configured (memory fallback)", async () => {
    const result = await checkRateLimit("chat", "user-123");
    expect(result.success).toBe(true);
    expect(result.limit).toBe(RATE_LIMIT_RULES.chat.limit);
    expect(result.remaining).toBeGreaterThanOrEqual(0);
    expect(result.remaining).toBeLessThanOrEqual(RATE_LIMIT_RULES.chat.limit);
  });

  it("should pass for unknown rule names", async () => {
    const result = await checkRateLimit("nonexistent" as RateLimitRuleName, "user-123");
    expect(result.success).toBe(true);
    expect(result.limit).toBe(0);
  });

  it("should use anon limits when isAnon is true", async () => {
    const result = await checkRateLimit("search", "ip-1.2.3.4", true);
    expect(result.success).toBe(true);
    expect(result.limit).toBe(RATE_LIMIT_RULES.search.limitAnon ?? RATE_LIMIT_RULES.search.limit);
  });

  it("should use auth limits when isAnon is false", async () => {
    const result = await checkRateLimit("search", "user-123", false);
    expect(result.success).toBe(true);
    expect(result.limit).toBe(RATE_LIMIT_RULES.search.limit);
  });
});

describe("getClientIP", () => {
  it("should extract IP from x-forwarded-for header", () => {
    const request = new Request("http://localhost", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(getClientIP(request)).toBe("1.2.3.4");
  });

  it("should fall back to x-real-ip", () => {
    const request = new Request("http://localhost", {
      headers: { "x-real-ip": "9.8.7.6" },
    });
    expect(getClientIP(request)).toBe("9.8.7.6");
  });

  it("should return unknown when no IP headers", () => {
    const request = new Request("http://localhost");
    expect(getClientIP(request)).toBe("unknown");
  });
});

describe("rateLimitResponse", () => {
  it("should return 429 with proper headers", () => {
    const reset = Date.now() + 60000;
    const result = { success: false, limit: 10, remaining: 0, reset };
    const response = rateLimitResponse(result);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
    expect(response.headers.get("X-RateLimit-Limit")).toBe("10");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
  });
});

describe("withRateLimitHeaders", () => {
  it("should add rate limit headers to response", () => {
    const response = NextResponse.json({ ok: true });
    const result = { success: true, limit: 30, remaining: 25, reset: Date.now() + 60000 };
    const updated = withRateLimitHeaders(response, result);

    expect(updated.headers.get("X-RateLimit-Limit")).toBe("30");
    expect(updated.headers.get("X-RateLimit-Remaining")).toBe("25");
    expect(updated.headers.get("X-RateLimit-Reset")).toBe(String(result.reset));
  });
});
