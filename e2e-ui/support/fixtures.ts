import { execFileSync } from 'node:child_process';
import path from 'node:path';
import {
  type APIRequestContext,
  type BrowserContext,
  type Page,
  test as base,
} from '@playwright/test';
import {
  becomeSeller,
  login,
  register,
  type Seller,
  type Session,
} from './api.ts';

const COMPOSE_FILE = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'docker-compose.yml',
);

const CLEAR_THROTTLE_KEYS =
  "for _, key in ipairs(redis.call('KEYS', ARGV[1])) do redis.call('DEL', key) end return 0";

function resetRateLimits(): void {
  if (process.env.E2E_SKIP_RATE_LIMIT_RESET) return;
  execFileSync(
    'docker',
    [
      'compose',
      '-f',
      COMPOSE_FILE,
      'exec',
      '-T',
      'redis',
      'redis-cli',
      'EVAL',
      CLEAR_THROTTLE_KEYS,
      '0',
      'throttle:*',
    ],
    { stdio: 'ignore' },
  );
}

export interface Actor<S extends Session = Session> {
  session: S;
  context: BrowserContext;
  page: Page;
}

export interface Actors {
  admin(): Promise<Session>;
  customer(label: string): Promise<Session>;
  seller(label: string): Promise<Seller>;
  customerInBrowser(label: string): Promise<Actor>;
  sellerInBrowser(label: string): Promise<Actor<Seller>>;
}

interface Fixtures {
  actors: Actors;
}

export const test = base.extend<Fixtures>({
  actors: async ({ playwright, browser, baseURL }, use) => {
    resetRateLimits();
    const requests: APIRequestContext[] = [];
    const contexts: BrowserContext[] = [];
    let admin: Promise<Session> | undefined;

    const apiContext = async () => {
      const request = await playwright.request.newContext({ baseURL });
      requests.push(request);
      return request;
    };
    const browserContext = async () => {
      const context = await browser.newContext({ baseURL });
      contexts.push(context);
      return context;
    };

    const actors: Actors = {
      admin: () => {
        admin ??= apiContext().then((request) =>
          login(
            request,
            process.env.E2E_ADMIN_EMAIL ?? 'admin@marketplace.local',
            process.env.E2E_ADMIN_PASSWORD ?? 'Admin12345!',
          ),
        );
        return admin;
      },
      customer: async (label) => register(await apiContext(), label),
      seller: async (label) =>
        becomeSeller(
          await register(await apiContext(), label),
          await actors.admin(),
        ),
      customerInBrowser: async (label) => {
        const context = await browserContext();
        const session = await register(context.request, label);
        return { session, context, page: await context.newPage() };
      },
      sellerInBrowser: async (label) => {
        const context = await browserContext();
        const session = await becomeSeller(
          await register(context.request, label),
          await actors.admin(),
        );
        return { session, context, page: await context.newPage() };
      },
    };

    await use(actors);

    await Promise.all(contexts.map((context) => context.close()));
    await Promise.all(requests.map((request) => request.dispose()));
  },
});

export { expect } from '@playwright/test';
