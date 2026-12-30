import { beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://campusx:test@localhost:5432/campusx',
  JWT_ACCESS_SECRET: 'test-secret-key-that-is-at-least-32-chars-long',
};

describe('redis config helpers', () => {
  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, BASE_ENV);
    delete process.env.REDIS_URL;
  });

  it('namespaces cache keys by tenant institutionId', async () => {
    const { tenantCacheKey } = await import('../src/config/redis');
    expect(tenantCacheKey('inst-1', 'academic', 'departments')).toBe(
      'tenant:inst-1:academic:departments',
    );
  });

  it('falls back cleanly when REDIS_URL is not configured', async () => {
    const { getRedisClient, getCachedJson, setCachedJson, invalidateCacheKeys } = await import(
      '../src/config/redis'
    );
    expect(getRedisClient()).toBeNull();
    await expect(getCachedJson('tenant:inst-1:academic:departments')).resolves.toBeNull();
    await expect(
      setCachedJson('tenant:inst-1:academic:departments', [{ id: '1' }], 60),
    ).resolves.toBeUndefined();
    await expect(invalidateCacheKeys('tenant:inst-1:academic:departments')).resolves.toBeUndefined();
  });
});
