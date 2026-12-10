export const API_BASE_URL = '/api/v1';

export const API_PATH = {
  AUTH_LOGIN: '/auth/login',
  AUTH_REGISTER: '/auth/register',
  AUTH_REFRESH: '/auth/refresh',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_VERIFY_EMAIL: '/auth/verify-email',
  AUTH_VERIFY_EMAIL_RESEND: '/auth/verify-email/resend',
} as const;

export const AUTH_REFRESH_LOCK = 'marketplace:auth-refresh';

export const API_HEADER = {
  AUTHORIZATION: 'Authorization',
  IDEMPOTENCY_KEY: 'Idempotency-Key',
  CORRELATION_ID: 'X-Correlation-Id',
} as const;

export const API_TAG = {
  ME: 'Me',
  CATEGORIES: 'Categories',
  PRODUCTS: 'Products',
  SELLER_PRODUCTS: 'SellerProducts',
  AUCTIONS: 'Auctions',
  CART: 'Cart',
  ORDERS: 'Orders',
  SELLER_ORDERS: 'SellerOrders',
  REVIEWS: 'Reviews',
  DISPUTES: 'Disputes',
  SELLER_APPLICATION: 'SellerApplication',
  FINANCE: 'Finance',
  ANALYTICS: 'Analytics',
  SELLER_APPLICATIONS: 'SellerApplications',
  MODERATION: 'Moderation',
} as const;

export const API_TAG_TYPES = Object.values(API_TAG);
