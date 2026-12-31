// redis.ts - optional Redis client & tenant-scoped JSON cache helpers.
// Falls back cleanly (cache miss) if REDIS_URL is unset or Redis is temporarily unreachable,
// so PostgreSQL + RLS remain the source of truth.
import Redis from 'ioredis';
import { env } from './env';

let client: Redis | null = null;

export function getRedisClient(): Redis | null {
  if (!env.REDIS_URL) return null;
  if (!client) {
    client = new Redis(env.REDIS_URL, {
      keyPrefix: env.REDIS_KEY_PREFIX,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    client.on('error', (err) => {
      console.error('[redis] connection error:', err.message);
    });
  }
  return client;
}

// Always namespace cache keys by institutionId so multi-tenant data never leaks across colleges.
export function tenantCacheKey(institutionId: string, namespace: string, id: string): string {
  return `tenant:${institutionId}:${namespace}:${id}`;
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (!redis) return null;
  try {
    const raw = await redis.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSec = env.REDIS_DEFAULT_TTL_SEC,
): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSec);
  } catch {
    // Non-fatal: cache write failure must not break API responses
  }
}

export async function invalidateCacheKeys(...keys: string[]): Promise<void> {
  const redis = getRedisClient();
  if (!redis || keys.length === 0) return;
  try {
    await redis.del(...keys);
  } catch {
    // Non-fatal
  }
}

export async function getOrSetTenantCache<T>(
  institutionId: string,
  namespace: string,
  id: string,
  ttlSec: number,
  loader: () => Promise<T>,
): Promise<T> {
  const key = tenantCacheKey(institutionId, namespace, id);
  const cached = await getCachedJson<T>(key);
  if (cached !== null) return cached;
  const fresh = await loader();
  await setCachedJson(key, fresh, ttlSec);
  return fresh;
}

// Distributed fixed-window counter for rate limiting across serverless instances.
// Returns null when Redis is not configured or unreachable so callers can fall back cleanly.
export async function incrementRateCounter(key: string, windowSec: number): Promise<number | null> {
  const redis = getRedisClient();
  if (!redis) return null;
  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, windowSec);
    return count;
  } catch {
    return null;
  }
}
