import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildTestEnv } from './test-env.js';

const outputOf = (error: unknown): string => {
  const { stdout, stderr, message } = error as {
    stdout?: Buffer;
    stderr?: Buffer;
    message?: string;
  };
  const output = [stdout?.toString(), stderr?.toString()]
    .filter(Boolean)
    .join('\n');
  return output || message || String(error);
};

export default function setup(): void {
  const env = buildTestEnv();
  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: {
        ...process.env,
        DATABASE_URL: env.DATABASE_URL,
        PRISMA_HIDE_UPDATE_MESSAGE: '1',
      },
      stdio: 'pipe',
    });
  } catch (error) {
    throw new Error(`Test database migration failed:\n${outputOf(error)}`, {
      cause: error,
    });
  }
}
