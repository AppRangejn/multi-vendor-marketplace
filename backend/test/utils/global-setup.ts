import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildTestEnv } from './test-env.js';

export default function setup(): void {
  const env = buildTestEnv();
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    env: {
      ...process.env,
      DATABASE_URL: env.DATABASE_URL,
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
    stdio: 'pipe',
  });
}
