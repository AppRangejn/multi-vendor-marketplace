import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { loadEnv, type ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

const ENV_DIR = '..';
const DEV_PORT = 5173;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ENV_DIR, '');
  const target = `http://localhost:${env.API_PORT || '3000'}`;
  const proxy: Record<string, ProxyOptions> = {
    '/api': { target },
    '/socket.io': { target, ws: true },
  };

  return {
    envDir: ENV_DIR,
    plugins: [react()],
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
    },
  };
});
