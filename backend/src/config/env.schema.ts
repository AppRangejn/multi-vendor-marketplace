import { z } from 'zod';
import {
  DEFAULT_COMMISSION_BPS,
  DURATION_PATTERN,
  DURATION_UNIT_SECONDS,
  NODE_ENV,
  OUTBOX_DEFAULTS,
  SELLER_ORDER_AUTO_COMPLETE,
} from '#common/constants/index.js';

const strictBool = () =>
  z.stringbool({ truthy: ['true', '1'], falsy: ['false', '0'] });
const bool = strictBool().default(false);

const duration = (fallback: string) =>
  z
    .string()
    .regex(DURATION_PATTERN, 'Expected a duration like 30s, 15m, 1h or 7d')
    .default(fallback)
    .transform((value) => {
      const [, amount, unit] = DURATION_PATTERN.exec(value) ?? [];
      return Number(amount) * DURATION_UNIT_SECONDS[unit];
    });

const csv = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

const envObjectSchema = z.object({
  NODE_ENV: z.enum(NODE_ENV).default(NODE_ENV.DEVELOPMENT),
  API_PORT: z.coerce.number().int().positive().default(3000),
  WORKER_METRICS_PORT: z.coerce.number().int().positive().default(3001),
  CORS_ORIGINS: csv,
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  FRONTEND_URL: z.url(),
  SWAGGER_ENABLED: strictBool().optional(),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
  LOG_PRETTY: bool,
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
  DATABASE_CONNECT_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(5_000),
  REDIS_URL: z.url(),
  MEILI_URL: z.url(),
  MEILI_MASTER_KEY: z.string().min(16),
  SEARCH_INDEX_PREFIX: z.string().min(1).default('dev'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: duration('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SECURE: bool,
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_CALLBACK_URL: z.url(),
  PLATFORM_COMMISSION_BPS: z.coerce
    .number()
    .int()
    .min(0)
    .max(10_000)
    .default(DEFAULT_COMMISSION_BPS),
  PAYMENT_MOCK_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  ORDER_AUTO_COMPLETE_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .default(SELLER_ORDER_AUTO_COMPLETE.DEFAULT_DAYS),
  OUTBOX_POLL_INTERVAL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(OUTBOX_DEFAULTS.POLL_INTERVAL_MS),
  OUTBOX_BATCH_SIZE: z.coerce
    .number()
    .int()
    .positive()
    .default(OUTBOX_DEFAULTS.BATCH_SIZE),
});

export const envSchema = envObjectSchema.transform((env) => ({
  ...env,
  SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== NODE_ENV.PRODUCTION,
}));

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
