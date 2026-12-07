import { defineConfig } from 'vitest/config';
import { buildTestEnv } from './test/utils/test-env.js';
import { srcAlias } from './vitest.shared.js';

export default defineConfig({
  resolve: { alias: srcAlias },
  test: {
    globals: true,
    include: ['test/**/*.e2e-spec.ts'],
    passWithNoTests: true,
    env: buildTestEnv(),
    globalSetup: ['./test/utils/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
