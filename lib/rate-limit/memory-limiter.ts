interface Bucket {
  tokens: number;
  lastRefill: number;
}

const buckets = new Map<string, Bucket>();

const CLEANUP_INTERVAL = 60_000;
const BUCKET_TTL = 120_000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.lastRefill > BUCKET_TTL) {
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
    bucket = { tokens: limit, lastRefill: now };
    buckets.set(bucketKey, bucket);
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
