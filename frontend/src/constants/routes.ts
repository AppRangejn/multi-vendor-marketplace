export const ROUTES = {
  HOME: '/',
  PRODUCT: '/products/:productId',
  CART: '/cart',
  CHECKOUT_SUCCESS: '/checkout/success',
  LOGIN: '/login',
  REGISTER: '/register',
  OAUTH_CALLBACK: '/auth/callback',
  ACCOUNT: '/account',
  SELLER: '/seller',
  ADMIN: '/admin',
} as const;

export const productPath = (productId: string) => `/products/${productId}`;

export const GOOGLE_SIGN_IN_URL = '/api/v1/auth/google';

export const RETURN_TO_STORAGE_KEY = 'auth:return-to';
