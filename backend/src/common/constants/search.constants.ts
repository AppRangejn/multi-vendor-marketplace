export const SEARCH_INDEX = {
  PRODUCTS: 'products',
} as const;

export const PRODUCT_SEARCH_ATTRIBUTES = {
  SEARCHABLE: ['title', 'description', 'categoryName', 'sellerName'],
  FILTERABLE: [
    'categoryId',
    'sellerId',
    'type',
    'price',
    'rating',
    'inStock',
    'status',
  ],
  SORTABLE: ['price', 'rating', 'createdAt'],
  FACETS: ['categoryId', 'sellerId', 'type', 'inStock'],
} as const;

export const SEARCH_CIRCUIT = {
  REQUEST_TIMEOUT_MS: 1_500,
  FAILURE_THRESHOLD: 3,
  OPEN_DURATION_MS: 30_000,
} as const;
