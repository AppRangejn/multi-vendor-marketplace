export const CATEGORY_LIMITS = {
  NAME_MAX_LENGTH: 100,
  SLUG_MAX_LENGTH: 120,
  MAX_DEPTH: 3,
} as const;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CATEGORY_ACTION = {
  CREATED: 'created',
  UPDATED: 'updated',
  DELETED: 'deleted',
} as const;
export type CategoryAction =
  (typeof CATEGORY_ACTION)[keyof typeof CATEGORY_ACTION];

export const ADVISORY_LOCK = {
  CATEGORY_TREE: 7_001,
  SELLER_PAYOUT: 7_002,
} as const;
