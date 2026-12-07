export const PRODUCT_TYPE = {
  FIXED_PRICE: 'FIXED_PRICE',
  AUCTION: 'AUCTION',
} as const;
export type ProductType = (typeof PRODUCT_TYPE)[keyof typeof PRODUCT_TYPE];

export const PRODUCT_STATUS = {
  DRAFT: 'DRAFT',
  PENDING_MODERATION: 'PENDING_MODERATION',
  ACTIVE: 'ACTIVE',
  REJECTED: 'REJECTED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ProductStatus =
  (typeof PRODUCT_STATUS)[keyof typeof PRODUCT_STATUS];

export const PURCHASABLE_PRODUCT_STATUSES: readonly ProductStatus[] = [
  PRODUCT_STATUS.ACTIVE,
];

export const PRODUCT_LIMITS = {
  TITLE_MAX_LENGTH: 200,
  DESCRIPTION_MAX_LENGTH: 5000,
  MAX_PRICE: 100_000_000,
  MAX_STOCK: 1_000_000,
  MODERATION_NOTE_MAX_LENGTH: 1000,
} as const;

export const SIMILAR_PRODUCTS_LIMIT = 8;
