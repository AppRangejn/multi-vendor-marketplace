import {
  CATALOG_PAGE_SIZE,
  CATALOG_PARAM as P,
  PRODUCT_TYPE,
  SEARCH_SORT,
  type ProductType,
  type SearchSort,
} from '@/constants/catalog';
import { PRODUCT_LIMITS, SEARCH_LIMITS } from '@/constants/validation';
import type { CatalogFilters, CatalogQuery } from '@/types/catalog';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = new Set<string>(Object.values(PRODUCT_TYPE));
const SORTS = new Set<string>(Object.values(SEARCH_SORT));

const uuid = (value: string | null) =>
  value && UUID.test(value) ? value : undefined;

const integer = (value: string | null, min: number, max: number) => {
  if (value === null || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : undefined;
};

const rating = (value: string | null) => {
  if (value === null || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) &&
    parsed >= SEARCH_LIMITS.MIN_RATING &&
    parsed <= SEARCH_LIMITS.MAX_RATING
    ? parsed
    : undefined;
};

export interface CatalogState {
  filters: CatalogFilters;
  page: number;
}

export function readCatalogParams(params: URLSearchParams): CatalogState {
  const q =
    params.get(P.QUERY)?.trim().slice(0, SEARCH_LIMITS.QUERY_MAX_LENGTH) ||
    undefined;
  const type = params.get(P.TYPE);
  const sort = params.get(P.SORT);
  const inStock = params.get(P.IN_STOCK);
  const filters: CatalogFilters = {
    q,
    categoryId: uuid(params.get(P.CATEGORY)),
    sellerId: uuid(params.get(P.SELLER)),
    type: type && TYPES.has(type) ? (type as ProductType) : undefined,
    minPrice: integer(params.get(P.MIN_PRICE), 0, PRODUCT_LIMITS.MAX_PRICE),
    maxPrice: integer(params.get(P.MAX_PRICE), 0, PRODUCT_LIMITS.MAX_PRICE),
    minRating: rating(params.get(P.MIN_RATING)),
    inStock: inStock === 'true' ? true : undefined,
    sort: sort && SORTS.has(sort) ? (sort as SearchSort) : undefined,
  };
  return {
    filters,
    page: integer(params.get(P.PAGE), 1, Number.MAX_SAFE_INTEGER) ?? 1,
  };
}

export function writeCatalogParams({
  filters,
  page,
}: CatalogState): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | boolean | undefined) => {
    if (value !== undefined && value !== '') params.set(key, String(value));
  };
  set(P.QUERY, filters.q);
  set(P.CATEGORY, filters.categoryId);
  set(P.SELLER, filters.sellerId);
  set(P.TYPE, filters.type);
  set(P.MIN_PRICE, filters.minPrice);
  set(P.MAX_PRICE, filters.maxPrice);
  set(P.MIN_RATING, filters.minRating);
  set(P.IN_STOCK, filters.inStock || undefined);
  set(P.SORT, filters.sort);
  if (page > 1) set(P.PAGE, page);
  return params;
}

export const toCatalogQuery = ({
  filters,
  page,
}: CatalogState): CatalogQuery => {
  const query: CatalogQuery = {
    limit: CATALOG_PAGE_SIZE,
    offset: (page - 1) * CATALOG_PAGE_SIZE,
  };
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) Object.assign(query, { [key]: value });
  }
  return query;
};

export const countActiveFilters = (filters: CatalogFilters): number =>
  [
    filters.categoryId,
    filters.sellerId,
    filters.type,
    filters.minPrice,
    filters.maxPrice,
    filters.minRating,
    filters.inStock,
  ].filter((value) => value !== undefined).length;
