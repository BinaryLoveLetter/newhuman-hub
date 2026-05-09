import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis/cloudflare";
import { RATE_LIMIT_RULES, type RateLimitRuleName } from "./config";
import { getRateLimitMultiplier, type TrustLevelName } from "@/lib/reputation/trust-levels";
import { memoryRateLimit } from "./memory-limiter";

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

let _redis: Redis | null = null;

function getRedis(): Redis | null {
  if (_redis) return _redis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  _redis = new Redis({ url, token });
  return _redis;
}

const limiters = new Map<string, Ratelimit>();

function getLimiter(
  key: string,
  limit: number,
  window: `${number} ${"s" | "m" | "h" | "d"}`
): Ratelimit {
  const cacheKey = `${key}:${limit}:${window}`;
  if (!limiters.has(cacheKey)) {
    const redis = getRedis();
    if (!redis) {
      throw new Error("Redis not configured");
    }
    limiters.set(
      cacheKey,
      new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, window),
        prefix: "agenthub:rl",
      })
    );
  }
  return limiters.get(cacheKey)!;
}

function parseWindowToMs(window: `${number} ${"s" | "m" | "h" | "d"}`): number {
  const match = window.match(/^(\d+)\s*(s|m|h|d)$/);
  if (!match) return 60_000;
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case "s": return value * 1000;
    case "m": return value * 60_000;
    case "h": return value * 3_600_000;
    case "d": return value * 86_400_000;
    default: return 60_000;
  }
}

export async function checkRateLimit(
  ruleName: RateLimitRuleName,
  identifier: string,
  isAnon: boolean = false,
  trustLevel?: TrustLevelName
): Promise<RateLimitResult> {
  const rule = RATE_LIMIT_RULES[ruleName];
  if (!rule) {
    return { success: true, limit: 0, remaining: 0, reset: 0 };
  }

  let multiplier = 1.0;
  if (trustLevel && !isAnon) {
    multiplier = getRateLimitMultiplier(trustLevel);
  }

  const baseLimit = isAnon ? (rule.limitAnon ?? rule.limit) : rule.limit;
  const effectiveLimit = Math.ceil(baseLimit * multiplier);

  const redis = getRedis();
  if (!redis) {
    const window = isAnon ? (rule.windowAnon ?? rule.window) : rule.window;
    const windowMs = parseWindowToMs(window);
    return memoryRateLimit(rule.key, effectiveLimit, windowMs, identifier);
  }

  const window = isAnon ? (rule.windowAnon ?? rule.window) : rule.window;

  try {
    const limiter = getLimiter(rule.key, effectiveLimit, window);
    const result = await limiter.limit(identifier);
    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  } catch {
    const windowMs = parseWindowToMs(window);
    return memoryRateLimit(rule.key, effectiveLimit, windowMs, identifier);
  }
}

export function getClientIP(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}
