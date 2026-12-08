import type { ProductType, SearchSort } from '#common/constants/index.js';

export interface ProductSearchDocument {
  id: string;
  title: string;
  description: string;
  type: ProductType;
  categoryId: string;
  categoryName: string;
  categoryPath: string[];
  sellerId: string;
  sellerName: string;
  price: number;
  rating: number;
  ratingCount: number;
  inStock: boolean;
  createdAt: number;
  version: number;
}

export interface ProductSearchQuery {
  q?: string;
  categoryIds?: string[];
  sellerId?: string;
  type?: ProductType;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStock?: boolean;
  sort: SearchSort;
  limit: number;
  offset: number;
}

export type FacetDistribution = Record<string, Record<string, number>>;

export interface ProductSearchResult {
  ids: string[];
  total: number;
  facets: FacetDistribution;
}

export interface ProductIndexWriter {
  upsert(documents: ProductSearchDocument[]): Promise<void>;
}

export interface SearchEngine {
  ensureProductIndex(): Promise<void>;
  countProducts(): Promise<number>;
  upsertProducts(documents: ProductSearchDocument[]): Promise<void>;
  deleteProducts(ids: string[]): Promise<void>;
  searchProducts(query: ProductSearchQuery): Promise<ProductSearchResult>;
  rebuildProducts(
    fill: (writer: ProductIndexWriter) => Promise<void>,
  ): Promise<void>;
}
