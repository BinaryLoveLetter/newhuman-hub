import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { RATE_LIMIT_RULES, type RateLimitRuleName } from "./config";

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

export async function checkRateLimit(
  ruleName: RateLimitRuleName,
  identifier: string,
  isAnon: boolean = false
): Promise<RateLimitResult> {
  const rule = RATE_LIMIT_RULES[ruleName];
  if (!rule) {
    return { success: true, limit: 0, remaining: 0, reset: 0 };
  }

  const redis = getRedis();
  if (!redis) {
    const limit = isAnon ? (rule.limitAnon ?? rule.limit) : rule.limit;
    return {
      success: true,
      limit,
      remaining: limit,
      reset: Date.now() + 60000,
    };
  }

  const limit = isAnon ? (rule.limitAnon ?? rule.limit) : rule.limit;
  const window = isAnon ? (rule.windowAnon ?? rule.window) : rule.window;

  try {
    const limiter = getLimiter(rule.key, limit, window);
    const result = await limiter.limit(identifier);
    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  } catch {
    return {
      success: true,
      limit,
      remaining: limit,
      reset: Date.now() + 60000,
    };
  }
}

export function getClientIP(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}
