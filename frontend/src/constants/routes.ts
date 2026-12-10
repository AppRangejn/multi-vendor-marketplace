export const ROUTES = {
  HOME: '/',
  PRODUCT: '/products/:productId',
  CART: '/cart',
  CHECKOUT_SUCCESS: '/checkout/success',
  LOGIN: '/login',
  REGISTER: '/register',
  OAUTH_CALLBACK: '/auth/callback',
  VERIFY_EMAIL: '/verify-email',
  ACCOUNT: '/account',
  ACCOUNT_ORDERS: '/account/orders',
  ACCOUNT_ORDER: '/account/orders/:orderId',
  ACCOUNT_DISPUTES: '/account/disputes',
  ACCOUNT_PROFILE: '/account/profile',
  SELLER: '/seller',
  SELLER_APPLY: '/seller/apply',
  SELLER_PRODUCTS: '/seller/products',
  SELLER_PRODUCT_NEW: '/seller/products/new',
  SELLER_PRODUCT_EDIT: '/seller/products/:productId',
  SELLER_AUCTIONS: '/seller/auctions',
  SELLER_ORDERS: '/seller/orders',
  SELLER_ORDER: '/seller/orders/:sellerOrderId',
  SELLER_DISPUTES: '/seller/disputes',
  SELLER_FINANCE: '/seller/finance',
  ADMIN: '/admin',
  ADMIN_SELLERS: '/admin/sellers',
  ADMIN_PRODUCTS: '/admin/products',
  ADMIN_CATEGORIES: '/admin/categories',
  ADMIN_DISPUTES: '/admin/disputes',
  ADMIN_DISPUTE: '/admin/disputes/:disputeId',
} as const;

export const accountOrderPath = (orderId: string) =>
  `/account/orders/${orderId}`;

export const sellerProductPath = (productId: string) =>
  `/seller/products/${productId}`;
export const sellerOrderPath = (sellerOrderId: string) =>
  `/seller/orders/${sellerOrderId}`;

export const adminDisputePath = (disputeId: string) =>
  `/admin/disputes/${disputeId}`;

export const productPath = (productId: string) => `/products/${productId}`;

export const GOOGLE_SIGN_IN_URL = '/api/v1/auth/google';

export const RETURN_TO_STORAGE_KEY = 'auth:return-to';
