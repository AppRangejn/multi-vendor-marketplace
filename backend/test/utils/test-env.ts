import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const TEST_MODE = 'test';
const TEST_DATABASE_SUFFIX = '_test';

export function buildTestEnv(): Record<string, string> {
  const rootDir = fileURLToPath(new URL('../../..', import.meta.url));
  const env = {
    ...loadEnv(TEST_MODE, rootDir, ''),
    ...process.env,
  } as Record<string, string>;

  const database = new URL(env.DATABASE_URL).pathname.slice(1);
  if (!database.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `Tests must run against a *${TEST_DATABASE_SUFFIX} database, got "${database}". Check DATABASE_URL in .env.test`,
    );
  }
  return env;
}
