import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { SearchEngine } from '#infrastructure/search/search-engine.port.js';
import type { CategoriesRepository } from '#modules/categories/repositories/categories.repository.js';
import type { CatalogQueryDto } from '../dto/catalog-query.dto.js';
import type {
  ProductsRepository,
  ProductWithDetails,
} from '../repositories/products.repository.js';
import { CatalogService } from './catalog.service.js';

const row = (id: string) =>
  ({
    id,
    type: 'FIXED_PRICE',
    title: id,
    description: '',
    price: 100,
    stock: 1,
    version: 1,
    ratingAvg: 0,
    ratingCount: 0,
    seller: { userId: 's1', storeName: 'S' },
    category: { id: 'c1', name: 'C', slug: 'c' },
    auction: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as unknown as ProductWithDetails;

function setup() {
  const search = { searchProducts: vi.fn() };
  const products = {
    findLiveByIds: vi.fn(),
    searchFallback: vi.fn().mockResolvedValue({
      items: [row('db-1')],
      total: 1,
      facets: { type: { FIXED_PRICE: 1 } },
    }),
  };
  const categories = {
    findAll: vi.fn().mockResolvedValue([
      { id: 'root', parentId: null },
      { id: 'child', parentId: 'root' },
    ]),
  };
  const store = new Map<string, unknown>();
  const cache = {
    catalogGeneration: vi.fn().mockResolvedValue(4),
    getOrLoad: vi.fn(
      async (
        _name: string,
        key: string,
        _ttl: number,
        load: () => Promise<unknown>,
      ) => {
        if (store.has(key)) return store.get(key);
        const value = await load();
        store.set(key, value);
        return value;
      },
    ),
    readMany: vi.fn(
      async (_name: string, keys: string[]) =>
        new Map(
          keys
            .filter((key) => store.has(key))
            .map((key) => [key, store.get(key)]),
        ),
    ),
    writeMany: vi.fn(async (entries: [string, unknown][]) => {
      for (const [key, value] of entries) store.set(key, value);
    }),
  };
  const metrics = { searchDegraded: { inc: vi.fn() } };
  const service = new CatalogService(
    products as unknown as ProductsRepository,
    categories as unknown as CategoriesRepository,
    search as unknown as SearchEngine,
    cache as unknown as CacheService,
    metrics as unknown as MetricsService,
  );
  return { service, search, products, cache, metrics, store };
}

const query = (overrides: Partial<CatalogQueryDto> = {}) =>
  ({ limit: 20, offset: 0, ...overrides }) as CatalogQueryDto;

describe('CatalogService.browse', () => {
  it('hydrates search hits from the database in relevance order', async () => {
    const { service, search, products, store } = setup();
    search.searchProducts.mockResolvedValue({
      ids: ['b', 'a'],
      total: 2,
      facets: { categoryId: { c1: 2 } },
    });
    products.findLiveByIds.mockResolvedValue([row('b'), row('a')]);

    const value = await service.browse(
      query({ q: 'lamp', categoryId: 'root' }),
    );

    expect(search.searchProducts).toHaveBeenCalledWith(
      expect.objectContaining({
        q: 'lamp',
        categoryIds: expect.arrayContaining(['root', 'child']),
        sort: 'relevance',
      }),
    );
    expect(value.items.map((p) => p.id)).toEqual(['b', 'a']);
    expect(value.facets).toEqual({
      categoryId: { c1: 2 },
      sellerId: {},
      type: {},
      inStock: {},
    });
    expect(value.degraded).toBe(false);
    expect([...store.keys()]).toEqual([
      expect.stringMatching(/^cache:catalog:g4:/),
      'cache:product:b',
      'cache:product:a',
    ]);
  });

  it('falls back to the database and does not cache a degraded page', async () => {
    const { service, search, metrics, store } = setup();
    search.searchProducts.mockRejectedValue(new Error('ECONNREFUSED'));

    const value = await service.browse(query());

    expect(value.degraded).toBe(true);
    expect(value.items.map((p) => p.id)).toEqual(['db-1']);
    expect(metrics.searchDegraded.inc).toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it('keeps cached search hits but shows fresh stock from product pages', async () => {
    const { service, search, products, store } = setup();
    search.searchProducts.mockResolvedValue({
      ids: ['a', 'b'],
      total: 2,
      facets: {},
    });
    products.findLiveByIds.mockResolvedValue([row('a'), row('b')]);
    await service.browse(query());

    store.delete('cache:product:b');
    products.findLiveByIds.mockResolvedValue([{ ...row('b'), stock: 7 }]);
    const value = await service.browse(query());

    expect(search.searchProducts).toHaveBeenCalledTimes(1);
    expect(products.findLiveByIds).toHaveBeenLastCalledWith(['b']);
    expect(value.items.map((p) => [p.id, p.stock])).toEqual([
      ['a', 1],
      ['b', 7],
    ]);
  });

  it('drops hits that are no longer live', async () => {
    const { service, search, products } = setup();
    search.searchProducts.mockResolvedValue({
      ids: ['a', 'gone'],
      total: 2,
      facets: {},
    });
    products.findLiveByIds.mockResolvedValue([row('a')]);

    const value = await service.browse(query());

    expect(value.items.map((p) => p.id)).toEqual(['a']);
  });

  it('stops calling a failing search engine once the circuit opens', async () => {
    const { service, search } = setup();
    search.searchProducts.mockRejectedValue(new Error('timeout'));
    for (let i = 0; i < 5; i++) await service.browse(query());
    expect(search.searchProducts).toHaveBeenCalledTimes(3);
  });

  it('returns an empty page for an unknown category without querying', async () => {
    const { service, search } = setup();
    const value = await service.browse(
      query({ categoryId: '00000000-0000-4000-8000-000000000000' }),
    );
    expect(value.items).toEqual([]);
    expect(search.searchProducts).not.toHaveBeenCalled();
  });

  it('rejects an inverted price range', async () => {
    const { service } = setup();
    await expect(
      service.browse(query({ minPrice: 500, maxPrice: 100 })),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});
