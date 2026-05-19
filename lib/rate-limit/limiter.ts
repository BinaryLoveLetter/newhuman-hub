import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis/cloudflare";
import { RATE_LIMIT_RULES, type RateLimitRuleName } from "./config";
import { getRateLimitMultiplier, type TrustLevelName } from "@/lib/reputation/trust-levels";
import { memoryRateLimit } from "./memory-limiter";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("RateLimit");

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

let _redis: Redis | null = null;
let _startupChecked = false;

/**
 * Detect deployment targets where multiple instances of this process likely
 * run concurrently. In any of these, the in-memory fallback is unsafe because
 * each instance keeps independent counters.
 */
function isLikelyMultiInstance(): boolean {
  // Vercel serverless / Edge: every region/cold-start is a separate instance.
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) return true;
  // Kubernetes: pods are independent processes.
  if (process.env.KUBERNETES_SERVICE_HOST) return true;
  // Explicit override (Docker swarm, multi-node, etc.).
  if (process.env.MULTI_INSTANCE === "1") return true;
  return false;
}

function checkStartupConfig() {
  if (_startupChecked) return;
  _startupChecked = true;

  const hasRedis = !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;
  if (hasRedis) return;

  const isProd = process.env.NODE_ENV === "production";
  const multiInstance = isLikelyMultiInstance();

  if (isProd && multiInstance) {
    // Loud warning rather than throw: a hard throw would take down the app
    // for a known-degraded but still-functional state. Ops should fix the
    // env vars; Sentry/structured logs will surface this.
    log.error(
      "Upstash Redis not configured in a multi-instance production deployment — " +
      "rate limits are PER-INSTANCE and effectively multiplied by replica count. " +
      "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.",
      { env: process.env.NODE_ENV, vercel: process.env.VERCEL, kubernetes: !!process.env.KUBERNETES_SERVICE_HOST }
    );
  } else if (isProd) {
    log.warn(
      "Upstash Redis not configured — using in-memory rate limit fallback. " +
      "OK for single-instance deployments only."
    );
  }
}

function getRedis(): Redis | null {
  checkStartupConfig();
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

// Sentry-grade alerting on Redis errors should not spam: log at most once per
// minute per error message.
const _errorLogCooldown = new Map<string, number>();
function logRedisErrorThrottled(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const now = Date.now();
  const last = _errorLogCooldown.get(message) ?? 0;
  if (now - last < 60_000) return;
  _errorLogCooldown.set(message, now);
  log.error("Upstash Redis 调用失败，降级到 in-memory rate limit", { message });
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
  } catch (err) {
    logRedisErrorThrottled(err);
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
