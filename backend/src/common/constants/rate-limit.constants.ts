export const THROTTLE = {
  DEFAULT: { name: 'default', ttl: 60_000, limit: 100 },
  LOGIN: { name: 'login', ttl: 60_000, limit: 5 },
  REGISTER: { name: 'register', ttl: 60_000, limit: 10 },
  REFRESH: { name: 'refresh', ttl: 60_000, limit: 30 },
  BID: { name: 'bid', ttl: 10_000, limit: 20 },
  CHECKOUT: { name: 'checkout', ttl: 60_000, limit: 10 },
  EMAIL_VERIFICATION_RESEND: {
    name: 'email-verification-resend',
    ttl: 15 * 60_000,
    limit: 3,
  },
  PASSWORD_CHANGE: { name: 'password-change', ttl: 15 * 60_000, limit: 5 },
  LOGIN_PER_EMAIL: { name: 'login-email', ttl: 15 * 60_000, limit: 10 },
} as const;

export const THROTTLE_KEY_PREFIX = 'throttle';
