import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { RedisLockService } from '#infrastructure/redis/redis-lock.service.js';
import { LockUnavailableError } from '#infrastructure/redis/redis-lock.service.js';
import type { SearchEngine } from '#infrastructure/search/search-engine.port.js';
import type { CategoriesRepository } from '#modules/categories/repositories/categories.repository.js';
import type {
  ProductsRepository,
  ProductWithDetails,
} from '#modules/products/repositories/products.repository.js';
import { SearchIndexerService } from './search-indexer.service.js';

const row = (id: string, status = 'ACTIVE') =>
  ({
    id,
    status,
    deletedAt: null,
    title: id,
    description: '',
    type: 'FIXED_PRICE',
    categoryId: 'c1',
    category: { id: 'c1', name: 'C', slug: 'c' },
    sellerId: 's1',
    seller: { userId: 's1', storeName: 'S' },
    price: 100,
    stock: 1,
    ratingAvg: 0,
    ratingCount: 0,
    version: 1,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    auction: null,
  }) as unknown as ProductWithDetails;

function setup() {
  const search = {
    upsertProducts: vi.fn(),
    deleteProducts: vi.fn(),
  };
  const products = { findManyByIds: vi.fn() };
  const categories = {
    findAll: vi.fn().mockResolvedValue([{ id: 'c1', parentId: null }]),
  };
  const locks = {
    withLocks: vi.fn(
      (_keys: string[], _ttl: number, work: () => Promise<unknown>) => work(),
    ),
  };
  const fingerprints = new Map<string, string>();
  const cache = {
    invalidateProducts: vi.fn().mockResolvedValue(undefined),
    bumpCatalogGeneration: vi.fn().mockResolvedValue(undefined),
    searchFingerprints: vi.fn((ids: string[]) =>
      Promise.resolve(ids.map((id) => fingerprints.get(id) ?? null)),
    ),
    storeSearchFingerprints: vi.fn((entries: Record<string, string>) => {
      for (const [id, value] of Object.entries(entries)) {
        fingerprints.set(id, value);
      }
      return Promise.resolve();
    }),
  };
  const indexer = new SearchIndexerService(
    search as unknown as SearchEngine,
    products as unknown as ProductsRepository,
    categories as unknown as CategoriesRepository,
    locks as unknown as RedisLockService,
    cache as unknown as CacheService,
  );
  return { indexer, search, products, locks, cache, fingerprints };
}

describe('SearchIndexerService', () => {
  it('upserts live products and removes hidden or missing ones from the current state', async () => {
    const { indexer, search, products, locks } = setup();
    products.findManyByIds.mockResolvedValue([
      row('live'),
      row('hidden', 'ARCHIVED'),
    ]);

    await indexer.syncProducts(['live', 'hidden', 'gone', 'live']);

    expect(locks.withLocks).toHaveBeenCalledWith(
      [
        'lock:search:product:live',
        'lock:search:product:hidden',
        'lock:search:product:gone',
      ],
      expect.any(Number),
      expect.any(Function),
    );
    expect(search.upsertProducts).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'live' }),
    ]);
    expect(search.deleteProducts).toHaveBeenCalledWith(['hidden', 'gone']);
  });

  it('retries while another worker holds the product lock', async () => {
    const { indexer, products, locks } = setup();
    products.findManyByIds.mockResolvedValue([]);
    locks.withLocks
      .mockRejectedValueOnce(new LockUnavailableError(['x']))
      .mockImplementationOnce((_k, _t, work: () => Promise<unknown>) => work());

    await indexer.syncProducts(['p1']);
    expect(locks.withLocks).toHaveBeenCalledTimes(2);
  });

  it('invalidates the cache only after the index write has landed', async () => {
    const { indexer, search, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    const order: string[] = [];
    search.upsertProducts.mockImplementation(() => {
      order.push('index');
      return Promise.resolve();
    });
    cache.invalidateProducts.mockImplementation(() => {
      order.push('evict');
      return Promise.resolve();
    });
    cache.bumpCatalogGeneration.mockImplementation(() => {
      order.push('bump');
      return Promise.resolve();
    });

    await indexer.syncProducts(['live']);

    expect(order).toEqual(['index', 'evict', 'bump']);
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['live']);
  });

  it('evicts product pages per chunk but bumps the catalog generation once', async () => {
    const { indexer, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([]);
    const ids = Array.from({ length: 250 }, (_, index) => `p${index}`);

    await indexer.syncProducts(ids);

    expect(cache.invalidateProducts).toHaveBeenCalledTimes(3);
    expect(
      cache.invalidateProducts.mock.calls.map(([chunk]) => chunk.length),
    ).toEqual([100, 100, 50]);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(1);
  });

  it('still bumps once for chunks already written when a later chunk fails', async () => {
    const { indexer, search, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    search.upsertProducts
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('meili down'));
    const ids = Array.from({ length: 150 }, (_, index) => `p${index}`);

    await expect(indexer.syncProducts(ids)).rejects.toThrow('meili down');
    expect(cache.invalidateProducts).toHaveBeenCalledTimes(1);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(1);
  });

  it('skips the catalog bump when only fields outside the index changed', async () => {
    const { indexer, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    await indexer.syncProducts(['live']);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(1);

    products.findManyByIds.mockResolvedValue([
      { ...row('live'), stock: 7, version: 2 },
    ]);
    await indexer.syncProducts(['live']);
    expect(cache.invalidateProducts).toHaveBeenCalledTimes(2);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(1);
  });

  it('bumps the catalog when a product sells out, changes price or leaves the index', async () => {
    const { indexer, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    await indexer.syncProducts(['live']);

    for (const next of [
      [{ ...row('live'), stock: 0 }],
      [{ ...row('live'), stock: 0, price: 200 }],
      [],
    ]) {
      products.findManyByIds.mockResolvedValue(next);
      await indexer.syncProducts(['live']);
    }
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(4);

    await indexer.syncProducts(['live']);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(4);
  });

  it('bumps when the previous fingerprints cannot be read', async () => {
    const { indexer, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    await indexer.syncProducts(['live']);
    cache.searchFingerprints.mockResolvedValueOnce(undefined as never);

    await indexer.syncProducts(['live']);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(2);
  });

  it('does not touch the cache when nothing was written', async () => {
    const { indexer, search, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    search.upsertProducts.mockRejectedValue(new Error('meili down'));

    await expect(indexer.syncProducts(['live'])).rejects.toThrow('meili down');
    await indexer.syncProducts([]);
    expect(cache.invalidateProducts).not.toHaveBeenCalled();
    expect(cache.bumpCatalogGeneration).not.toHaveBeenCalled();
  });

  it('bumps the catalog generation once after a full rebuild', async () => {
    const { indexer, search, products, cache } = setup();
    const writer = { upsert: vi.fn().mockResolvedValue(undefined) };
    Object.assign(search, {
      rebuildProducts: vi.fn(
        async (fill: (w: typeof writer) => Promise<void>) => fill(writer),
      ),
    });
    Object.assign(products, {
      findLiveBatch: vi
        .fn()
        .mockResolvedValueOnce([row('a'), row('b')])
        .mockResolvedValueOnce([]),
      findIdsChangedSince: vi
        .fn()
        .mockResolvedValue(
          Array.from({ length: 150 }, (_, index) => `p${index}`),
        ),
    });
    products.findManyByIds.mockResolvedValue([]);

    await expect(indexer.reindexAll()).resolves.toBe(2);
    expect(cache.storeSearchFingerprints).toHaveBeenCalledWith({
      a: expect.any(String),
      b: expect.any(String),
    });
    expect(cache.invalidateProducts).toHaveBeenCalledTimes(2);
    expect(cache.bumpCatalogGeneration).toHaveBeenCalledTimes(1);
  });
});
