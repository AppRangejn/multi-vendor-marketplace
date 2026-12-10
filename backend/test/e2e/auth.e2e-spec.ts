import type { INestApplication } from '@nestjs/common';
import { hash } from 'argon2';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  COOKIE,
  DI_TOKEN,
  ERROR_CODE,
  ROLE,
  THROTTLE,
} from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../utils/create-test-app.js';

const EMAIL_DOMAIN = 'auth.e2e.test';
const PASSWORD = 'Password123!';
const emailFor = (name: string) => `${name}@${EMAIL_DOMAIN}`;

const setCookies = (res: request.Response): string[] => {
  const header = res.headers['set-cookie'] as unknown;
  if (Array.isArray(header)) return header as string[];
  return typeof header === 'string' ? [header] : [];
};

const refreshCookieOf = (res: request.Response): string | undefined =>
  setCookies(res)
    .find((cookie) => cookie.startsWith(`${COOKIE.REFRESH_TOKEN}=`))
    ?.split(';')[0];

describe('Auth, users & roles (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let redis: Redis;

  const http = () => request(app.getHttpServer());

  const register = (name: string) =>
    http()
      .post('/api/v1/auth/register')
      .send({ email: emailFor(name), password: PASSWORD, name });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    await prisma.user.deleteMany({
      where: { email: { endsWith: EMAIL_DOMAIN } },
    });
  });

  beforeEach(async () => {
    await redis.flushdb();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { endsWith: EMAIL_DOMAIN } },
    });
    await app.close();
  });

  describe('registration & login', () => {
    it('registers a customer, returns an access token and sets an httpOnly refresh cookie', async () => {
      const res = await register('alice').expect(201);

      expect(res.body).toMatchObject({
        tokenType: 'Bearer',
        expiresIn: expect.any(Number),
        user: {
          email: emailFor('alice'),
          name: 'alice',
          roles: [ROLE.CUSTOMER],
          hasPassword: true,
        },
      });
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.user).not.toHaveProperty('passwordHash');

      const cookie = setCookies(res).find((c) =>
        c.startsWith(`${COOKIE.REFRESH_TOKEN}=`),
      );
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    });

    it('rejects a duplicate email case-insensitively with EMAIL_TAKEN', async () => {
      await register('bob').expect(201);
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ email: emailFor('BOB'), password: PASSWORD, name: 'Bob' })
        .expect(409);
      expect(res.body.code).toBe(ERROR_CODE.EMAIL_TAKEN);
    });

    it('validates the registration payload', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({
          email: 'not-an-email',
          password: 'short',
          name: '',
          roles: ['ADMIN'],
        })
        .expect(400);
      expect(res.body.code).toBe(ERROR_CODE.VALIDATION_FAILED);
      expect(res.body.details).toEqual(
        expect.arrayContaining(
          ['email', 'password', 'name', 'roles'].map((field) =>
            expect.objectContaining({ field }),
          ),
        ),
      );
    });

    it('logs in with valid credentials and rejects a wrong password', async () => {
      await register('carol').expect(201);

      await http()
        .post('/api/v1/auth/login')
        .send({ email: emailFor('carol'), password: PASSWORD })
        .expect(200);

      const res = await http()
        .post('/api/v1/auth/login')
        .send({ email: emailFor('carol'), password: 'WrongPassword1!' })
        .expect(401);
      expect(res.body.code).toBe(ERROR_CODE.INVALID_CREDENTIALS);
    });

    it('answers an unknown email exactly like a wrong password', async () => {
      const res = await http()
        .post('/api/v1/auth/login')
        .send({ email: emailFor('nobody'), password: PASSWORD })
        .expect(401);
      expect(res.body.code).toBe(ERROR_CODE.INVALID_CREDENTIALS);
    });
  });

  describe('rate limiting', () => {
    it(`blocks login after ${THROTTLE.LOGIN.limit} attempts per minute`, async () => {
      for (let attempt = 0; attempt < THROTTLE.LOGIN.limit; attempt++) {
        const res = await http()
          .post('/api/v1/auth/login')
          .send({ email: emailFor('brute'), password: 'WrongPassword1!' })
          .expect(401);
        expect(Number(res.headers['x-ratelimit-remaining'])).toBe(
          THROTTLE.LOGIN.limit - attempt - 1,
        );
      }

      const blocked = await http()
        .post('/api/v1/auth/login')
        .send({ email: emailFor('brute'), password: 'WrongPassword1!' })
        .expect(429);
      expect(blocked.body.code).toBe(ERROR_CODE.RATE_LIMITED);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    });

    it(`blocks one account after ${THROTTLE.LOGIN_PER_EMAIL.limit} attempts from any number of IPs`, async () => {
      for (
        let attempt = 0;
        attempt < THROTTLE.LOGIN_PER_EMAIL.limit;
        attempt++
      ) {
        await http()
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', `203.0.113.${attempt + 1}`)
          .send({ email: emailFor('target'), password: 'WrongPassword1!' })
          .expect(401);
      }

      const blocked = await http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.200')
        .send({ email: emailFor('TARGET'), password: 'WrongPassword1!' })
        .expect(429);
      expect(blocked.body.code).toBe(ERROR_CODE.RATE_LIMITED);

      await http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.201')
        .send({ email: emailFor('someone-else'), password: 'WrongPassword1!' })
        .expect(401);
    });

    it(`blocks refresh after ${THROTTLE.REFRESH.limit} attempts per minute from one IP`, async () => {
      const refresh = (ip: string) =>
        http()
          .post('/api/v1/auth/refresh')
          .set('X-Forwarded-For', ip)
          .set('Cookie', `${COOKIE.REFRESH_TOKEN}=guessed-token`);

      for (let attempt = 0; attempt < THROTTLE.REFRESH.limit; attempt++) {
        await refresh('198.51.100.7').expect(401);
      }
      const blocked = await refresh('198.51.100.7').expect(429);
      expect(blocked.body.code).toBe(ERROR_CODE.RATE_LIMITED);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

      await refresh('198.51.100.8').expect(401);
    });

    it('keeps the login limit separate from other routes', async () => {
      for (let attempt = 0; attempt <= THROTTLE.LOGIN.limit; attempt++) {
        await http()
          .post('/api/v1/auth/login')
          .send({
            email: emailFor('brute'),
            password: 'WrongPassword1!',
          });
      }
      await http().get('/health').expect(200);
      await register('dave').expect(201);
    });
  });

  describe('refresh token rotation', () => {
    it('rotates the refresh token and detects reuse of the old one', async () => {
      const first = refreshCookieOf(await register('erin').expect(201));
      expect(first).toBeDefined();

      const rotated = await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', first!)
        .expect(200);
      const second = refreshCookieOf(rotated);
      expect(second).toBeDefined();
      expect(second).not.toBe(first);
      expect(rotated.body.accessToken).toEqual(expect.any(String));

      const replay = await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', first!)
        .expect(401);
      expect(replay.body.code).toBe(ERROR_CODE.REFRESH_TOKEN_REUSED);
      expect(refreshCookieOf(replay)).toBe(`${COOKIE.REFRESH_TOKEN}=`);

      const afterReuse = await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', second!)
        .expect(401);
      expect(afterReuse.body.code).toBe(ERROR_CODE.REFRESH_TOKEN_INVALID);
    });

    it('lets exactly one of two concurrent refreshes win', async () => {
      const cookie = refreshCookieOf(await register('frank').expect(201))!;
      const results = await Promise.all(
        [0, 1].map(() =>
          http().post('/api/v1/auth/refresh').set('Cookie', cookie),
        ),
      );
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 401,
      ]);
    });

    it('rejects a refresh without a cookie', async () => {
      const res = await http().post('/api/v1/auth/refresh').expect(401);
      expect(res.body.code).toBe(ERROR_CODE.REFRESH_TOKEN_INVALID);
    });

    it('revokes the refresh token on logout', async () => {
      const cookie = refreshCookieOf(await register('grace').expect(201))!;
      const res = await http()
        .post('/api/v1/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
      expect(refreshCookieOf(res)).toBe(`${COOKIE.REFRESH_TOKEN}=`);

      const after = await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookie)
        .expect(401);
      expect(after.body.code).toBe(ERROR_CODE.REFRESH_TOKEN_INVALID);
    });

    it('stores only hashes of refresh tokens', async () => {
      const cookie = refreshCookieOf(await register('heidi').expect(201))!;
      const raw = decodeURIComponent(cookie.split('=')[1]);
      const user = await prisma.user.findUniqueOrThrow({
        where: { email: emailFor('heidi') },
        include: { refreshTokens: true },
      });
      expect(user.refreshTokens).toHaveLength(1);
      expect(user.refreshTokens[0].tokenHash).not.toBe(raw);
      expect(user.refreshTokens[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  describe('users & roles', () => {
    it('requires a bearer token for /users/me', async () => {
      const res = await http().get('/api/v1/users/me').expect(401);
      expect(res.body.code).toBe(ERROR_CODE.UNAUTHORIZED);

      const bad = await http()
        .get('/api/v1/users/me')
        .set('Authorization', 'Bearer not-a-jwt')
        .expect(401);
      expect(bad.body.code).toBe(ERROR_CODE.ACCESS_TOKEN_INVALID);
    });

    it('returns and updates the current profile', async () => {
      const { accessToken } = (await register('ivan').expect(201)).body as {
        accessToken: string;
      };
      const auth = { Authorization: `Bearer ${accessToken}` };

      await http()
        .get('/api/v1/users/me')
        .set(auth)
        .expect(200)
        .expect((res) => expect(res.body.email).toBe(emailFor('ivan')));

      const updated = await http()
        .patch('/api/v1/users/me')
        .set(auth)
        .send({ name: '  Ivan Petrenko  ' })
        .expect(200);
      expect(updated.body.name).toBe('Ivan Petrenko');

      await http()
        .patch('/api/v1/users/me')
        .set(auth)
        .send({ roles: [ROLE.ADMIN] })
        .expect(400);
    });

    it('restricts the user list to admins', async () => {
      const customer = (await register('judy').expect(201)).body as {
        accessToken: string;
      };
      const forbidden = await http()
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${customer.accessToken}`)
        .expect(403);
      expect(forbidden.body.code).toBe(ERROR_CODE.FORBIDDEN);

      await prisma.user.create({
        data: {
          email: emailFor('admin'),
          name: 'Admin',
          passwordHash: await hash(PASSWORD),
          roles: [ROLE.ADMIN],
          emailVerified: true,
        },
      });
      const admin = await http()
        .post('/api/v1/auth/login')
        .send({ email: emailFor('admin'), password: PASSWORD })
        .expect(200);

      const list = await http()
        .get('/api/v1/users?limit=2')
        .set('Authorization', `Bearer ${admin.body.accessToken}`)
        .expect(200);
      expect(list.body.items).toHaveLength(2);
      expect(list.body.meta).toMatchObject({ limit: 2, offset: 0 });
    });

    it('picks up role changes on the next refresh', async () => {
      const registered = await register('kate').expect(201);
      await prisma.user.update({
        where: { email: emailFor('kate') },
        data: { roles: [ROLE.CUSTOMER, ROLE.SELLER] },
      });
      const refreshed = await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', refreshCookieOf(registered)!)
        .expect(200);
      expect(refreshed.body.user.roles).toEqual([ROLE.CUSTOMER, ROLE.SELLER]);
    });
  });

  describe('Google OAuth', () => {
    it('redirects to Google with a state bound to an httpOnly cookie', async () => {
      const res = await http().get('/api/v1/auth/google').expect(302);
      const location = new URL(res.headers.location as string);
      expect(location.hostname).toBe('accounts.google.com');
      expect(location.searchParams.get('client_id')).toBe(
        'e2e-google-client-id',
      );
      expect(location.searchParams.get('scope')).toBe('openid email profile');

      const state = location.searchParams.get('state');
      const cookie = setCookies(res).find((c) =>
        c.startsWith(`${COOKIE.OAUTH_STATE}=`),
      );
      expect(state).toBeTruthy();
      expect(cookie).toContain(`${COOKIE.OAUTH_STATE}=${state}`);
      expect(cookie).toMatch(/HttpOnly/i);
    });

    it('redirects back to the frontend with an error on a forged state', async () => {
      const res = await http()
        .get('/api/v1/auth/google/callback?code=abc&state=forged')
        .set('Cookie', `${COOKIE.OAUTH_STATE}=expected`)
        .expect(302);
      const location = new URL(res.headers.location as string);
      expect(location.pathname).toBe('/auth/callback');
      expect(location.searchParams.get('error')).toBe(ERROR_CODE.OAUTH_FAILED);
      expect(refreshCookieOf(res)).toBeUndefined();
    });
  });
});
