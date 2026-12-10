export const AUTH = {
  TOKEN_TYPE: 'Bearer',
  JWT_ALGORITHM: 'HS256',
  REFRESH_TOKEN_BYTES: 48,
  OAUTH_STATE_BYTES: 32,
  OAUTH_STATE_TTL_MS: 10 * 60_000,
  GOOGLE_STRATEGY: 'google',
  GOOGLE_SCOPES: ['openid', 'email', 'profile'],
  FRONTEND_OAUTH_CALLBACK_PATH: '/auth/callback',
  DUMMY_PASSWORD: 'timing-equalizer-password',
  EMAIL_VERIFICATION_TOKEN_BYTES: 32,
  EMAIL_VERIFICATION_TTL_MS: 24 * 60 * 60_000,
  FRONTEND_VERIFY_EMAIL_PATH: '/verify-email',
  ACCESS_REVOCATION_KEY_PREFIX: 'auth:access-revoked-before',
} as const;

export const DURATION_PATTERN = /^(\d+)([smhd])$/;

export const DURATION_UNIT_SECONDS: Readonly<Record<string, number>> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
};
