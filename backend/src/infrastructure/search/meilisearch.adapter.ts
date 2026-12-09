import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Index, Meilisearch, MeilisearchApiError } from 'meilisearch';
import {
  PRODUCT_SEARCH_ATTRIBUTES,
  SEARCH_CIRCUIT,
  SEARCH_INDEX,
  SEARCH_LIMITS,
  SEARCH_SORT,
  type SearchSort,
} from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type {
  ProductIndexWriter,
  ProductSearchDocument,
  ProductSearchQuery,
  ProductSearchResult,
  SearchEngine,
} from './search-engine.port.js';

const SORT_RULES: Readonly<Record<SearchSort, string[]>> = {
  [SEARCH_SORT.RELEVANCE]: [],
  [SEARCH_SORT.NEWEST]: ['createdAt:desc'],
  [SEARCH_SORT.PRICE_ASC]: ['price:asc'],
  [SEARCH_SORT.PRICE_DESC]: ['price:desc'],
  [SEARCH_SORT.RATING_DESC]: ['rating:desc'],
};

const quote = (value: string) => `"${value.replace(/(["\\])/g, '\\$1')}"`;

export function buildProductFilter(query: ProductSearchQuery): string[] {
  const filter: string[] = [];
  if (query.categoryIds?.length) {
    filter.push(
      query.categoryIds.map((id) => `categoryPath = ${quote(id)}`).join(' OR '),
    );
  }
  if (query.sellerId) filter.push(`sellerId = ${quote(query.sellerId)}`);
  if (query.type) filter.push(`type = ${quote(query.type)}`);
  if (query.minPrice !== undefined) filter.push(`price >= ${query.minPrice}`);
  if (query.maxPrice !== undefined) filter.push(`price <= ${query.maxPrice}`);
  if (query.minRating !== undefined)
    filter.push(`rating >= ${query.minRating}`);
  if (query.inStock !== undefined) filter.push(`inStock = ${query.inStock}`);
  return filter;
}

export const searchWindow = ({
  limit,
  offset,
}: Pick<ProductSearchQuery, 'limit' | 'offset'>) =>
  offset % limit === 0
    ? { page: offset / limit + 1, hitsPerPage: limit }
    : { limit, offset };

@Injectable()
export class MeilisearchAdapter implements SearchEngine {
  private readonly client: Meilisearch;
  private readonly productsUid: string;

  constructor(config: ConfigService<Env, true>) {
    this.client = new Meilisearch({
      host: config.get('MEILI_URL', { infer: true }),
      apiKey: config.get('MEILI_MASTER_KEY', { infer: true }),
      timeout: SEARCH_CIRCUIT.REQUEST_TIMEOUT_MS,
      defaultWaitOptions: { timeout: SEARCH_LIMITS.TASK_TIMEOUT_MS },
    });
    this.productsUid = `${config.get('SEARCH_INDEX_PREFIX', { infer: true })}_${SEARCH_INDEX.PRODUCTS}`;
  }

  async ensureProductIndex(): Promise<void> {
    await this.configure(this.productsUid);
  }

  async countProducts(): Promise<number> {
    try {
      return (await this.products().getStats()).numberOfDocuments;
    } catch (error) {
      if (error instanceof MeilisearchApiError && error.response.status === 404)
        return 0;
      throw error;
    }
  }

  async upsertProducts(documents: ProductSearchDocument[]): Promise<void> {
    if (documents.length === 0) return;
    await this.wait(
      this.products().addDocuments(documents, { primaryKey: 'id' }),
    );
  }

  async deleteProducts(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.wait(this.products().deleteDocuments(ids));
  }

  async searchProducts(
    query: ProductSearchQuery,
  ): Promise<ProductSearchResult> {
    const response = await this.products().search(query.q ?? '', {
      filter: buildProductFilter(query),
      sort: SORT_RULES[query.sort],
      facets: [...PRODUCT_SEARCH_ATTRIBUTES.FACETS],
      attributesToRetrieve: ['id'],
      ...searchWindow(query),
    });
    return {
      ids: response.hits.map((hit) => String(hit.id)),
      total:
        'totalHits' in response && typeof response.totalHits === 'number'
          ? response.totalHits
          : (response.estimatedTotalHits ?? response.hits.length),
      facets: response.facetDistribution ?? {},
    };
  }

  async rebuildProducts(
    fill: (writer: ProductIndexWriter) => Promise<void>,
  ): Promise<void> {
    const staging = `${this.productsUid}_rebuild`;
    await this.client.deleteIndexIfExists(staging);
    await this.configure(staging);
    const index = this.client.index<ProductSearchDocument>(staging);
    await fill({
      upsert: async (documents) => {
        if (documents.length > 0) {
          await this.wait(index.addDocuments(documents, { primaryKey: 'id' }));
        }
      },
    });
    await this.configure(this.productsUid);
    await this.wait(
      this.client.swapIndexes([
        { indexes: [this.productsUid, staging], rename: false },
      ]),
    );
    await this.wait(this.client.deleteIndex(staging));
  }

  private products(): Index<ProductSearchDocument> {
    return this.client.index<ProductSearchDocument>(this.productsUid);
  }

  private async configure(uid: string): Promise<void> {
    try {
      await this.client.getIndex(uid);
    } catch (error) {
      if (
        !(error instanceof MeilisearchApiError) ||
        error.response.status !== 404
      ) {
        throw error;
      }
      await this.wait(this.client.createIndex(uid, { primaryKey: 'id' }));
    }
    await this.wait(
      this.client.index(uid).updateSettings({
        searchableAttributes: [...PRODUCT_SEARCH_ATTRIBUTES.SEARCHABLE],
        filterableAttributes: [
          ...new Set([
            ...PRODUCT_SEARCH_ATTRIBUTES.FILTERABLE,
            ...PRODUCT_SEARCH_ATTRIBUTES.FACETS,
          ]),
        ],
        sortableAttributes: [...PRODUCT_SEARCH_ATTRIBUTES.SORTABLE],
        pagination: { maxTotalHits: SEARCH_LIMITS.MAX_TOTAL_HITS },
      }),
    );
  }

  private async wait(task: ReturnType<Index['addDocuments']>): Promise<void> {
    const result = await task.waitTask();
    if (result.status === 'failed') {
      throw new Error(
        `Meilisearch task ${result.uid} failed: ${result.error?.message ?? 'unknown error'}`,
      );
    }
  }
}
