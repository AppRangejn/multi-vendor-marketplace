import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

export function buildTestEnv(): Record<string, string> {
  const rootDir = fileURLToPath(new URL('../../..', import.meta.url));
  const env = { ...loadEnv('', rootDir, ''), ...process.env } as Record<
    string,
    string
  >;

  const db = new URL(env.DATABASE_URL);
  if (!db.pathname.endsWith('_test')) db.pathname += '_test';
  const redis = new URL(env.REDIS_URL);
  redis.pathname = '/1';

  return {
    ...env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'warn',
    LOG_PRETTY: 'false',
    DATABASE_URL: db.toString(),
    REDIS_URL: redis.toString(),
    SEARCH_INDEX_PREFIX: 'test',
    GOOGLE_CLIENT_ID: 'e2e-google-client-id',
    GOOGLE_CLIENT_SECRET: 'e2e-google-client-secret',
    COOKIE_SECURE: 'false',
    TRUST_PROXY_HOPS: '1',
  };
}
