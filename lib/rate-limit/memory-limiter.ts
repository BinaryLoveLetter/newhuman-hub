/**
 * Process-local rate limiter — used as a fallback when Upstash Redis is
 * unavailable (dev or transient outage).
 *
 * ⚠️  CRITICAL: this limiter only sees requests landing on the SAME process.
 * In a multi-instance deployment (Vercel serverless, Kubernetes pods,
 * multi-node Docker, etc.) each instance keeps an independent counter, so
 * the effective rate is `configured_limit × instance_count`. Production
 * deployments MUST configure UPSTASH_REDIS_REST_URL/TOKEN.
 *
 * The window-aware TTL bumps stale buckets only well after their longest
 * window expires, so 1-day rules don't get prematurely reset.
 */

interface Bucket {
  tokens: number;
  lastRefill: number;
  windowMs: number;
}

const buckets = new Map<string, Bucket>();

const CLEANUP_INTERVAL = 60_000;
// Multiplier on top of a bucket's own window before it can be evicted.
// 2× window means a 1-minute rule survives at least 2 minutes idle, a 1-day
// rule survives at least 2 days. This keeps token-bucket counting honest.
const TTL_MULTIPLIER = 2;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    const ttl = bucket.windowMs * TTL_MULTIPLIER;
    if (now - bucket.lastRefill > ttl) {
      buckets.delete(key);
    }
  }
}

export function memoryRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  identifier: string
): { success: boolean; limit: number; remaining: number; reset: number } {
  cleanup();

  const bucketKey = `${key}:${identifier}`;
  const now = Date.now();
  const refillRate = limit / windowMs;

  let bucket = buckets.get(bucketKey);

  if (!bucket) {
    bucket = { tokens: limit, lastRefill: now, windowMs };
    buckets.set(bucketKey, bucket);
  } else {
    // If the window changed (config reload), reset to the new window length.
    bucket.windowMs = windowMs;
  }

  const elapsed = now - bucket.lastRefill;
  bucket.tokens = Math.min(limit, bucket.tokens + elapsed * refillRate);
  bucket.lastRefill = now;

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return {
      success: true,
      limit,
      remaining: Math.floor(bucket.tokens),
      reset: now + Math.ceil((1 - bucket.tokens) / refillRate),
    };
  }

  return {
    success: false,
    limit,
    remaining: 0,
    reset: now + Math.ceil((1 - bucket.tokens) / refillRate),
  };
}

export function resetMemoryBuckets() {
  buckets.clear();
}
