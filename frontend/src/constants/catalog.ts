export const PRODUCT_TYPE = {
  FIXED_PRICE: 'FIXED_PRICE',
  AUCTION: 'AUCTION',
} as const;

export type ProductType = (typeof PRODUCT_TYPE)[keyof typeof PRODUCT_TYPE];

export const PRODUCT_TYPE_LABEL: Readonly<Record<ProductType, string>> = {
  [PRODUCT_TYPE.FIXED_PRICE]: 'Фіксована ціна',
  [PRODUCT_TYPE.AUCTION]: 'Аукціон',
};

export const SEARCH_SORT = {
  RELEVANCE: 'relevance',
  NEWEST: 'newest',
  PRICE_ASC: 'price_asc',
  PRICE_DESC: 'price_desc',
  RATING_DESC: 'rating_desc',
} as const;

export type SearchSort = (typeof SEARCH_SORT)[keyof typeof SEARCH_SORT];

export const SEARCH_SORT_LABEL: Readonly<Record<SearchSort, string>> = {
  [SEARCH_SORT.RELEVANCE]: 'За релевантністю',
  [SEARCH_SORT.NEWEST]: 'Спочатку нові',
  [SEARCH_SORT.PRICE_ASC]: 'Спочатку дешевші',
  [SEARCH_SORT.PRICE_DESC]: 'Спочатку дорожчі',
  [SEARCH_SORT.RATING_DESC]: 'За рейтингом',
};

export const CATALOG_PAGE_SIZE = 20;
export const REVIEWS_PAGE_SIZE = 10;
export const SEARCH_DEBOUNCE_MS = 400;
export const SELLER_FACET_LIMIT = 8;

export const MIN_RATING_OPTIONS = [4, 3, 2, 1] as const;

export const CATALOG_PARAM = {
  QUERY: 'q',
  CATEGORY: 'categoryId',
  SELLER: 'sellerId',
  TYPE: 'type',
  MIN_PRICE: 'minPrice',
  MAX_PRICE: 'maxPrice',
  MIN_RATING: 'minRating',
  IN_STOCK: 'inStock',
  SORT: 'sort',
  PAGE: 'page',
} as const;
