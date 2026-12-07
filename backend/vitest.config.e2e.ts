import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { srcAlias } from './vitest.shared.js';

/**
 * Test profile derived from the root .env (or from CI variables): its own database
 * (`<db>_test`), Redis DB 1 and search index prefix, so e2e never touches dev data.
 */
function testEnv(): Record<string, string> {
  const rootDir = fileURLToPath(new URL('..', import.meta.url));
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
  };
}

export default defineConfig({
  resolve: { alias: srcAlias },
  test: {
    globals: true,
    include: ['test/**/*.e2e-spec.ts'],
    passWithNoTests: true,
    env: testEnv(),
    // e2e suites share one Postgres/Redis/Meilisearch: run files sequentially.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
