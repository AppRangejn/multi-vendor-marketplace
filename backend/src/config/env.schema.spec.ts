import { envSchema, validateEnv } from './env.schema.js';

const validEnv = {
  FRONTEND_URL: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379/0',
  MEILI_URL: 'http://localhost:7700',
  MEILI_MASTER_KEY: 'a-master-key-of-16+',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
};

describe('env schema', () => {
  it('applies defaults and coerces types', () => {
    const env = validateEnv({
      ...validEnv,
      API_PORT: '4000',
      LOG_PRETTY: 'true',
      CORS_ORIGINS: 'http://a, http://b',
    });

    expect(env.API_PORT).toBe(4000);
    expect(env.LOG_PRETTY).toBe(true);
    expect(env.CORS_ORIGINS).toEqual(['http://a', 'http://b']);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PLATFORM_COMMISSION_BPS).toBe(1000);
  });

  it('fails fast listing every invalid variable', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        JWT_ACCESS_SECRET: 'short',
        DATABASE_URL: 'nope',
      }),
    ).toThrow(
      /JWT_ACCESS_SECRET[\s\S]*DATABASE_URL|DATABASE_URL[\s\S]*JWT_ACCESS_SECRET/,
    );
  });

  it.each([
    ['TRUE', true],
    ['1', true],
    ['false', false],
    ['0', false],
  ])('parses SWAGGER_ENABLED=%s case-insensitively', (value, expected) => {
    expect(
      validateEnv({ ...validEnv, SWAGGER_ENABLED: value }).SWAGGER_ENABLED,
    ).toBe(expected);
  });

  it.each([
    ['production', false],
    ['development', true],
    ['test', true],
  ])('defaults SWAGGER_ENABLED for NODE_ENV=%s to %s', (nodeEnv, expected) => {
    expect(
      validateEnv({ ...validEnv, NODE_ENV: nodeEnv }).SWAGGER_ENABLED,
    ).toBe(expected);
  });

  it.each(['maybe', 'yes', 'on', 'enabled', 'n'])(
    'rejects SWAGGER_ENABLED=%s outside the strict true/1/false/0 set',
    (value) => {
      expect(() =>
        validateEnv({ ...validEnv, SWAGGER_ENABLED: value }),
      ).toThrow(/SWAGGER_ENABLED/);
    },
  );

  it.each([
    ['30s', 30],
    ['15m', 900],
    ['2h', 7200],
    ['1d', 86_400],
  ])('converts JWT_ACCESS_TTL=%s to %i seconds', (value, seconds) => {
    expect(
      validateEnv({ ...validEnv, JWT_ACCESS_TTL: value }).JWT_ACCESS_TTL,
    ).toBe(seconds);
  });

  it('rejects a malformed JWT_ACCESS_TTL', () => {
    expect(() =>
      validateEnv({ ...validEnv, JWT_ACCESS_TTL: '15 minutes' }),
    ).toThrow(/JWT_ACCESS_TTL/);
  });

  it('rejects LOG_PRETTY=yes', () => {
    expect(() => validateEnv({ ...validEnv, LOG_PRETTY: 'yes' })).toThrow(
      /LOG_PRETTY/,
    );
  });

  it('rejects a commission outside 0..10000 bps', () => {
    expect(
      envSchema.safeParse({ ...validEnv, PLATFORM_COMMISSION_BPS: '10001' })
        .success,
    ).toBe(false);
  });
});
