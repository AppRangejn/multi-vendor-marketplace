import type { Redis } from 'ioredis';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { CacheService } from './cache.service.js';

function setup(redis: Partial<Record<keyof Redis, unknown>>) {
  const inc = vi.fn();
  const cache = new CacheService(
    redis as unknown as Redis,
    { cacheRequests: { inc } } as unknown as MetricsService,
  );
  return { cache, inc };
}

describe('CacheService', () => {
  it('serves a hit without loading', async () => {
    const { cache, inc } = setup({ get: vi.fn().mockResolvedValue('{"a":1}') });
    const load = vi.fn();
    await expect(cache.getOrLoad('x', 'k', 60, load)).resolves.toEqual({
      a: 1,
    });
    expect(load).not.toHaveBeenCalled();
    expect(inc).toHaveBeenCalledWith({ cache: 'x', result: 'hit' });
  });

  it('loads and stores on a miss unless told not to cache', async () => {
    const set = vi.fn();
    const { cache } = setup({ get: vi.fn().mockResolvedValue(null), set });
    await cache.getOrLoad('x', 'k', 60, () => Promise.resolve({ ok: true }));
    expect(set).toHaveBeenCalledWith('k', '{"ok":true}', 'EX', 60);

    set.mockClear();
    await cache.getOrLoad(
      'x',
      'k',
      60,
      () => Promise.resolve(1),
      () => false,
    );
    expect(set).not.toHaveBeenCalled();
  });

  it('keeps serving from the source when Redis is down', async () => {
    const down = () => Promise.reject(new Error('ECONNREFUSED'));
    const { cache, inc } = setup({
      get: vi.fn(down),
      set: vi.fn(down),
      incr: vi.fn(down),
    });
    await expect(
      cache.getOrLoad('x', 'k', 60, () => Promise.resolve('fresh')),
    ).resolves.toBe('fresh');
    await expect(cache.invalidateProduct('p1')).resolves.toBeUndefined();
    expect(inc).toHaveBeenCalledWith({ cache: 'x', result: 'error' });
  });

  it('reads and writes product pages in bulk', async () => {
    const pipeline = { set: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
    const { cache, inc } = setup({
      mget: vi.fn().mockResolvedValue(['{"id":"a"}', null]),
      pipeline: () => pipeline,
    });

    const found = await cache.readMany('product', ['k:a', 'k:b']);
    expect([...found]).toEqual([['k:a', { id: 'a' }]]);
    expect(inc).toHaveBeenCalledWith({ cache: 'product', result: 'hit' });
    expect(inc).toHaveBeenCalledWith({ cache: 'product', result: 'miss' });

    await cache.writeMany([['k:b', { id: 'b' }]], 300);
    expect(pipeline.set).toHaveBeenCalledWith('k:b', '{"id":"b"}', 'EX', 300);
  });

  it('drops product pages without invalidating whole catalog pages', async () => {
    const del = vi.fn();
    const incr = vi.fn();
    const { cache } = setup({ del, incr });
    await cache.invalidateProducts(['p1', 'p2']);
    expect(del).toHaveBeenCalledWith('cache:product:p1', 'cache:product:p2');
    expect(incr).not.toHaveBeenCalled();
  });
});
