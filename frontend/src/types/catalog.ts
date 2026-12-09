import type { ProductType, SearchSort } from '@/constants/catalog';
import type { Paginated } from './api';

export interface ProductSeller {
  id: string;
  storeName: string;
}

export interface PublicSeller {
  userId: string;
  storeName: string;
  description: string | null;
  since: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
}

export interface ProductRating {
  average: number;
  count: number;
}

export interface ProductAuction {
  startPrice: number;
  bidStep: number;
  currentPrice: number;
  minNextBid: number;
  bidsCount: number;
  startsAt: string;
  endsAt: string;
  status: string;
}

export interface Product {
  id: string;
  type: ProductType;
  title: string;
  description: string;
  price: number | null;
  stock: number;
  inStock: boolean;
  version: number;
  seller: ProductSeller;
  category: ProductCategory;
  rating: ProductRating;
  auction: ProductAuction | null;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogFacets {
  categoryId: Record<string, number>;
  sellerId: Record<string, number>;
  type: Record<string, number>;
  inStock: Record<string, number>;
}

export interface CatalogPage extends Paginated<Product> {
  facets: CatalogFacets;
  degraded: boolean;
}

export interface CatalogFilters {
  q?: string;
  categoryId?: string;
  sellerId?: string;
  type?: ProductType;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStock?: boolean;
  sort?: SearchSort;
}

export interface CatalogQuery extends CatalogFilters {
  limit: number;
  offset: number;
}

export interface CategoryNode extends ProductCategory {
  parentId: string | null;
  children: CategoryNode[];
}

export interface Review {
  id: string;
  productId: string;
  rating: number;
  text: string | null;
  author: { displayName: string };
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductLiveState {
  stock: number;
  price: number | null;
  available: boolean;
}
