export const THROTTLE = {
  DEFAULT: { name: 'default', ttl: 60_000, limit: 100 },
  LOGIN: { name: 'login', ttl: 60_000, limit: 5 },
  BID: { name: 'bid', ttl: 10_000, limit: 20 },
  CHECKOUT: { name: 'checkout', ttl: 60_000, limit: 10 },
} as const;
