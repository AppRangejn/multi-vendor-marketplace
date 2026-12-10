export const APP_NAME = 'multi-vendor-marketplace';

export const API_PREFIX = 'api';
export const API_DEFAULT_VERSION = '1';
export const SWAGGER_PATH = 'api/docs';

export const OPS_ROUTE = {
  HEALTH: 'health',
  METRICS: 'metrics',
} as const;

export const PAGINATION = {
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const METADATA_KEY = {
  IS_PUBLIC: 'app:is-public',
  OPTIONAL_AUTH: 'app:optional-auth',
  ROLES: 'app:roles',
  IDEMPOTENT: 'app:idempotent',
  THROTTLE_PER_EMAIL: 'app:throttle-per-email',
} as const;

export const NODE_ENV = {
  DEVELOPMENT: 'development',
  TEST: 'test',
  PRODUCTION: 'production',
} as const;
export type NodeEnv = (typeof NODE_ENV)[keyof typeof NODE_ENV];
