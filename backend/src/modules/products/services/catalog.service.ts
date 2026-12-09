import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CACHE_KEY,
  CACHE_TTL_SECONDS,
  DI_TOKEN,
  PRODUCT_SEARCH_ATTRIBUTES,
  SEARCH_CIRCUIT,
  SEARCH_SORT,
} from '#common/constants/index.js';
import {
  EntityNotFoundException,
  RequestValidationException,
} from '#common/exceptions/app.exception.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { CircuitBreaker } from '#infrastructure/search/circuit-breaker.js';
import type {
  FacetDistribution,
  ProductSearchQuery,
  ProductSearchResult,
  SearchEngine,
} from '#infrastructure/search/search-engine.port.js';
import { CategoriesRepository } from '#modules/categories/repositories/categories.repository.js';
import { CategoryTree } from '#modules/categories/services/category-tree.js';
import type { CatalogQueryDto } from '../dto/catalog-query.dto.js';
import type {
  CatalogFacetsDto,
  CatalogPageDto,
} from '../dto/catalog-response.dto.js';
import { PublicProductDto } from '../dto/product-response.dto.js';
import {
  type ProductWithDetails,
  ProductsRepository,
} from '../repositories/products.repository.js';

const CACHE_NAME = { PRODUCT: 'product', CATALOG: 'catalog' } as const;

const normalizeFacets = (facets: FacetDistribution): CatalogFacetsDto =>
  Object.fromEntries(
    PRODUCT_SEARCH_ATTRIBUTES.FACETS.map((facet) => [
      facet,
      facets[facet] ?? {},
    ]),
  ) as unknown as CatalogFacetsDto;

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);
  private readonly breaker = new CircuitBreaker({
    failureThreshold: SEARCH_CIRCUIT.FAILURE_THRESHOLD,
    openDurationMs: SEARCH_CIRCUIT.OPEN_DURATION_MS,
  });

  constructor(
    private readonly products: ProductsRepository,
    private readonly categories: CategoriesRepository,
    @Inject(DI_TOKEN.SEARCH_ENGINE) private readonly search: SearchEngine,
    private readonly cache: CacheService,
    private readonly metrics: MetricsService,
  ) {}

  async browse(dto: CatalogQueryDto): Promise<CatalogPageDto> {
    const query = await this.toSearchQuery(dto);
    if (query.categoryIds?.length === 0) return this.page([], 0, {}, query);

    let hits: ProductSearchResult;
    try {
      hits = await this.cache.getOrLoad(
        CACHE_NAME.CATALOG,
        await this.catalogKey(query),
        CACHE_TTL_SECONDS.CATALOG_QUERY,
        () => this.breaker.execute(() => this.search.searchProducts(query)),
      );
    } catch (error) {
      return this.fallback(query, error);
    }
    return this.page(
      await this.hydrate(hits.ids),
      hits.total,
      hits.facets,
      query,
    );
  }

  product(id: string): Promise<PublicProductDto> {
    return this.cache.getOrLoad(
      CACHE_NAME.PRODUCT,
      CACHE_KEY.product(id),
      CACHE_TTL_SECONDS.PRODUCT,
      async () => PublicProductDto.from(await this.requireLive(id)),
    );
  }

  async similar(id: string): Promise<PublicProductDto[]> {
    const product = await this.requireLive(id);
    const similar = await this.products.findSimilar(product);
    return similar.map((p) => PublicProductDto.from(p));
  }

  private async catalogKey(query: ProductSearchQuery): Promise<string> {
    return CACHE_KEY.catalogQuery(
      await this.cache.catalogGeneration(),
      createHash('sha256').update(JSON.stringify(query)).digest('hex'),
    );
  }

  private async hydrate(ids: readonly string[]): Promise<PublicProductDto[]> {
    const cached = await this.cache.readMany<PublicProductDto>(
      CACHE_NAME.PRODUCT,
      ids.map((id) => CACHE_KEY.product(id)),
    );
    const byId = new Map<string, PublicProductDto>();
    const missing: string[] = [];
    for (const id of ids) {
      const hit = cached.get(CACHE_KEY.product(id));
      if (hit) byId.set(id, hit);
      else missing.push(id);
    }
    const loaded = (await this.products.findLiveByIds(missing)).map((p) =>
      PublicProductDto.from(p),
    );
    await this.cache.writeMany(
      loaded.map((dto) => [CACHE_KEY.product(dto.id), dto] as const),
      CACHE_TTL_SECONDS.PRODUCT,
    );
    for (const dto of loaded) byId.set(dto.id, dto);
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  private async fallback(
    query: ProductSearchQuery,
    error: unknown,
  ): Promise<CatalogPageDto> {
    this.metrics.searchDegraded.inc();
    this.logger.warn(
      { err: error, circuit: this.breaker.state },
      'Search engine unavailable, serving catalog from the database',
    );
    const fallback = await this.products.searchFallback(query);
    return this.page(
      fallback.items.map((p) => PublicProductDto.from(p)),
      fallback.total,
      fallback.facets,
      query,
      true,
    );
  }

  private page(
    items: PublicProductDto[],
    total: number,
    facets: FacetDistribution,
    query: ProductSearchQuery,
    degraded = false,
  ): CatalogPageDto {
    return {
      items,
      meta: { total, limit: query.limit, offset: query.offset },
      facets: normalizeFacets(facets),
      degraded,
    };
  }

  private async toSearchQuery(
    dto: CatalogQueryDto,
  ): Promise<ProductSearchQuery> {
    if (
      dto.minPrice !== undefined &&
      dto.maxPrice !== undefined &&
      dto.minPrice > dto.maxPrice
    ) {
      throw new RequestValidationException([
        {
          field: 'maxPrice',
          errors: ['maxPrice must not be less than minPrice'],
        },
      ]);
    }
    return {
      q: dto.q,
      categoryIds: dto.categoryId
        ? new CategoryTree(await this.categories.findAll()).subtreeIds(
            dto.categoryId,
          )
        : undefined,
      sellerId: dto.sellerId,
      type: dto.type,
      minPrice: dto.minPrice,
      maxPrice: dto.maxPrice,
      minRating: dto.minRating,
      inStock: dto.inStock,
      sort: dto.sort ?? (dto.q ? SEARCH_SORT.RELEVANCE : SEARCH_SORT.NEWEST),
      limit: dto.limit,
      offset: dto.offset,
    };
  }

  private async requireLive(id: string): Promise<ProductWithDetails> {
    const product = await this.products.findLive(id);
    if (!product) throw new EntityNotFoundException('Product');
    return product;
  }
}
