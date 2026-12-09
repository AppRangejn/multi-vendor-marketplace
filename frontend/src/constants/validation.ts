export const EMAIL_MAX_LENGTH = 254;

export const PASSWORD_POLICY = {
  MIN_LENGTH: 8,
  MAX_LENGTH: 72,
} as const;

export const USER_LIMITS = {
  NAME_MAX_LENGTH: 100,
} as const;

export const SEARCH_LIMITS = {
  QUERY_MAX_LENGTH: 100,
  MIN_RATING: 0,
  MAX_RATING: 5,
} as const;

export const PRODUCT_LIMITS = {
  MAX_PRICE: 100_000_000,
} as const;

export const REVIEW_RULES = {
  MIN_RATING: 1,
  MAX_RATING: 5,
  TEXT_MAX_LENGTH: 2000,
} as const;

export const DISPUTE_RULES = {
  OPEN_WINDOW_MS: 14 * 24 * 60 * 60 * 1000,
  REASON_MAX_LENGTH: 2000,
} as const;
