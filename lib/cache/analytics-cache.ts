import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AnalyticsCache");

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

const TTL = {
  TODAY: 60_000,
  WEEKLY: 300_000,
  MONTHLY: 1_800_000,
} as const;

function cleanup() {
  const now = Date.now();
  let removed = 0;
  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) {
      store.delete(key);
      removed++;
    }
  }
  if (removed > 0) log.info("缓存清理", { removed, remaining: store.size });
}

setInterval(cleanup, 120_000);
cleanup();

export function getCached<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCache<T>(key: string, data: T, ttl: keyof typeof TTL = "TODAY"): void {
  store.set(key, {
    data,
    expiresAt: Date.now() + TTL[ttl],
  });
}

export function invalidateCache(pattern?: string): void {
  if (!pattern) {
    store.clear();
    log.info("全部缓存已清除");
    return;
  }
  let removed = 0;
  for (const key of store.keys()) {
    if (key.includes(pattern)) {
      store.delete(key);
      removed++;
    }
  }
  if (removed > 0) log.info("部分缓存已清除", { pattern, removed });
}

export { TTL };
