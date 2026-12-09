import { API_DEFAULT_VERSION, API_PREFIX } from './app.constants.js';

export const HEADER = {
  CORRELATION_ID: 'x-correlation-id',
  IDEMPOTENCY_KEY: 'idempotency-key',
  CACHE_CONTROL: 'Cache-Control',
  CONTENT_TYPE: 'Content-Type',
  CONTENT_DISPOSITION: 'Content-Disposition',
  RETRY_AFTER: 'Retry-After',
} as const;

export const RETRY_AFTER_SECONDS = 1;

export const CACHE_CONTROL_NO_STORE = 'no-store';

export const CORRELATION_ID_MAX_LENGTH = 128;

export const COOKIE = {
  REFRESH_TOKEN: 'refresh_token',
  OAUTH_STATE: 'oauth_state',
} as const;

export const REFRESH_COOKIE_PATH = `/${API_PREFIX}/v${API_DEFAULT_VERSION}/auth`;
export const OAUTH_STATE_COOKIE_PATH = `${REFRESH_COOKIE_PATH}/google`;

export const IDEMPOTENCY = {
  KEY_MIN_LENGTH: 8,
  KEY_MAX_LENGTH: 128,
  KEY_PATTERN: /^[\x21-\x7E]+$/,
  PENDING_RESPONSE_STATUS: 0,
  TTL_MS: 24 * 60 * 60_000,
  SCOPE: {
    CHECKOUT: 'checkout',
    BID: 'bid',
    REFUND: 'refund',
  },
} as const;
export type IdempotencyScope =
  (typeof IDEMPOTENCY.SCOPE)[keyof typeof IDEMPOTENCY.SCOPE];
