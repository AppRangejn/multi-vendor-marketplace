import { defineConfig } from 'vitest/config';
import { srcAlias } from './vitest.shared.js';

export default defineConfig({
  resolve: { alias: srcAlias },
  test: {
    globals: true,
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./test/utils/unit-setup.ts'],
    passWithNoTests: true,
  },
});
