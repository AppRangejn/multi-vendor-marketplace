export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  OAUTH_CALLBACK: '/auth/callback',
  ACCOUNT: '/account',
  SELLER: '/seller',
  ADMIN: '/admin',
} as const;

export const GOOGLE_SIGN_IN_URL = '/api/v1/auth/google';

export const RETURN_TO_STORAGE_KEY = 'auth:return-to';
