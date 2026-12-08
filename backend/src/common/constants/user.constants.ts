export const AUTH_PROVIDER = {
  LOCAL: 'LOCAL',
  GOOGLE: 'GOOGLE',
} as const;
export type AuthProvider = (typeof AUTH_PROVIDER)[keyof typeof AUTH_PROVIDER];

export const SELLER_APPLICATION_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type SellerApplicationStatus =
  (typeof SELLER_APPLICATION_STATUS)[keyof typeof SELLER_APPLICATION_STATUS];

export const PASSWORD_POLICY = {
  MIN_LENGTH: 8,
  MAX_LENGTH: 72,
} as const;

export const USER_LIMITS = {
  NAME_MAX_LENGTH: 100,
  STORE_NAME_MIN_LENGTH: 2,
  STORE_NAME_MAX_LENGTH: 100,
  STORE_DESCRIPTION_MAX_LENGTH: 2000,
  REJECT_REASON_MAX_LENGTH: 1000,
} as const;
