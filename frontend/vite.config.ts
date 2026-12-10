import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import react from '@vitejs/plugin-react';
import type { ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

const ROOT_ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url));
const DEV_PORT = 5173;
const DEFAULT_API_PORT = '3000';

const VENDOR_CHUNKS = [
  { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
  {
    name: 'mui',
    test: /node_modules[\\/](@mui[\\/](material|system|utils|styled-engine|private-theming|icons-material)|@emotion)[\\/]/,
  },
  {
    name: 'vendor',
    test: /node_modules[\\/](react-router|@reduxjs|redux|react-redux|immer|reselect|formik|yup|lodash-es|socket\.io-client|engine\.io-client)[\\/]/,
  },
];

const rootEnv = (): Record<string, string | undefined> =>
  existsSync(ROOT_ENV_FILE)
    ? parseEnv(readFileSync(ROOT_ENV_FILE, 'utf8'))
    : {};

export default defineConfig(() => {
  const apiPort =
    process.env.API_PORT ?? rootEnv().API_PORT ?? DEFAULT_API_PORT;
  const target = `http://localhost:${apiPort}`;
  const proxy: Record<string, ProxyOptions> = {
    '/api': { target },
    '/socket.io': { target, ws: true },
  };

  return {
    plugins: [react()],
    build: {
      rolldownOptions: {
        output: { codeSplitting: { groups: VENDOR_CHUNKS } },
      },
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: { port: DEV_PORT, strictPort: true, proxy },
    preview: { port: DEV_PORT, strictPort: true, proxy },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      restoreMocks: true,
      testTimeout: 15_000,
    },
  };
});
