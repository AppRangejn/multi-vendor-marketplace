import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';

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
    server: { port: DEV_PORT, strictPort: true, proxy },
    preview: { port: DEV_PORT, strictPort: true, proxy },
  };
});
