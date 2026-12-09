export const SEARCH_INDEX = {
  PRODUCTS: 'products',
} as const;

export const PRODUCT_SEARCH_ATTRIBUTES = {
  SEARCHABLE: ['title', 'categoryName', 'sellerName', 'description'],
  FILTERABLE: [
    'categoryPath',
    'sellerId',
    'type',
    'price',
    'rating',
    'inStock',
  ],
  SORTABLE: ['price', 'rating', 'createdAt'],
  FACETS: ['categoryId', 'sellerId', 'type', 'inStock'],
} as const;

export const SEARCH_SORT = {
  RELEVANCE: 'relevance',
  NEWEST: 'newest',
  PRICE_ASC: 'price_asc',
  PRICE_DESC: 'price_desc',
  RATING_DESC: 'rating_desc',
} as const;
export type SearchSort = (typeof SEARCH_SORT)[keyof typeof SEARCH_SORT];

export const SEARCH_LIMITS = {
  QUERY_MAX_LENGTH: 100,
  MIN_RATING: 0,
  MAX_RATING: 5,
  REINDEX_BATCH_SIZE: 500,
  MAX_TOTAL_HITS: 10_000,
  TASK_TIMEOUT_MS: 10_000,
  INDEX_LOCK_TTL_MS: 15_000,
} as const;

export const SEARCH_CIRCUIT = {
  REQUEST_TIMEOUT_MS: 1_500,
  FAILURE_THRESHOLD: 3,
  OPEN_DURATION_MS: 30_000,
} as const;

export const LOCK_KEY = {
  searchProduct: (productId: string) => `lock:search:product:${productId}`,
  searchReindex: 'lock:search:reindex',
} as const;
