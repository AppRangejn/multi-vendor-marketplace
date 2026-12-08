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
    createdAt: new Date(),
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
  const cache = {
    invalidateProducts: vi.fn().mockResolvedValue(undefined),
    bumpCatalogGeneration: vi.fn().mockResolvedValue(undefined),
  };
  const indexer = new SearchIndexerService(
    search as unknown as SearchEngine,
    products as unknown as ProductsRepository,
    categories as unknown as CategoriesRepository,
    locks as unknown as RedisLockService,
    cache as unknown as CacheService,
  );
  return { indexer, search, products, locks, cache };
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
      order.push('cache');
      return Promise.resolve();
    });

    await indexer.syncProducts(['live']);

    expect(order).toEqual(['index', 'cache']);
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['live']);
  });

  it('does not invalidate the cache when the index write fails', async () => {
    const { indexer, search, products, cache } = setup();
    products.findManyByIds.mockResolvedValue([row('live')]);
    search.upsertProducts.mockRejectedValue(new Error('meili down'));

    await expect(indexer.syncProducts(['live'])).rejects.toThrow('meili down');
    expect(cache.invalidateProducts).not.toHaveBeenCalled();
  });
});
