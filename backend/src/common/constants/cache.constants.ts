const PREFIX = 'cache';

export const CACHE_KEY = {
  product: (productId: string) => `${PREFIX}:product:${productId}`,
  catalogGeneration: `${PREFIX}:catalog:gen`,
  catalogQuery: (generation: number, queryHash: string) =>
    `${PREFIX}:catalog:g${generation}:${queryHash}`,
  categories: `${PREFIX}:categories`,
  searchFingerprints: `${PREFIX}:search:fingerprints`,
} as const;

export const CACHE_TTL_SECONDS = {
  PRODUCT: 300,
  CATALOG_QUERY: 60,
  CATEGORIES: 3600,
} as const;
