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
  const cache = {
    catalogGeneration: vi.fn().mockResolvedValue(4),
    getOrLoad: vi.fn(
      (
        _name: string,
        _key: string,
        _ttl: number,
        load: () => Promise<unknown>,
        shouldCache: (v: unknown) => boolean,
      ) => load().then((value) => ({ value, cached: shouldCache(value) })),
    ),
  };
  const metrics = { searchDegraded: { inc: vi.fn() } };
  const service = new CatalogService(
    products as unknown as ProductsRepository,
    categories as unknown as CategoriesRepository,
    search as unknown as SearchEngine,
    cache as unknown as CacheService,
    metrics as unknown as MetricsService,
  );
  return { service, search, products, cache, metrics };
}

const query = (overrides: Partial<CatalogQueryDto> = {}) =>
  ({ limit: 20, offset: 0, ...overrides }) as CatalogQueryDto;

type Wrapped = {
  value: Awaited<ReturnType<CatalogService['browse']>>;
  cached: boolean;
};

describe('CatalogService.browse', () => {
  it('hydrates search hits from the database in relevance order', async () => {
    const { service, search, products } = setup();
    search.searchProducts.mockResolvedValue({
      ids: ['b', 'a'],
      total: 2,
      facets: { categoryId: { c1: 2 } },
    });
    products.findLiveByIds.mockResolvedValue([row('b'), row('a')]);

    const { value, cached } = (await service.browse(
      query({ q: 'lamp', categoryId: 'root' }),
    )) as unknown as Wrapped;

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
    expect(cached).toBe(true);
  });

  it('falls back to the database and does not cache a degraded page', async () => {
    const { service, search, metrics } = setup();
    search.searchProducts.mockRejectedValue(new Error('ECONNREFUSED'));

    const { value, cached } = (await service.browse(
      query(),
    )) as unknown as Wrapped;

    expect(value.degraded).toBe(true);
    expect(value.items.map((p) => p.id)).toEqual(['db-1']);
    expect(metrics.searchDegraded.inc).toHaveBeenCalled();
    expect(cached).toBe(false);
  });

  it('stops calling a failing search engine once the circuit opens', async () => {
    const { service, search } = setup();
    search.searchProducts.mockRejectedValue(new Error('timeout'));
    for (let i = 0; i < 5; i++) await service.browse(query());
    expect(search.searchProducts).toHaveBeenCalledTimes(3);
  });

  it('returns an empty page for an unknown category without querying', async () => {
    const { service, search } = setup();
    const { value } = (await service.browse(
      query({ categoryId: '00000000-0000-4000-8000-000000000000' }),
    )) as unknown as Wrapped;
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
