import type { INestApplication } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  DI_TOKEN,
  ERROR_CODE,
  THROTTLE_KEY_PREFIX,
} from '../../src/common/constants/index.js';
import type { DomainEvent } from '../../src/common/types/domain-event.interface.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import type {
  MailMessage,
  Mailer,
} from '../../src/infrastructure/mailer/mailer.port.js';
import { EmailVerificationHandler } from '../../src/modules/auth/handlers/email-verification.handler.js';
import { GoogleAuthService } from '../../src/modules/auth/services/google-auth.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';

const EMAIL_DOMAIN = 'verify.e2e.test';
const PASSWORD = 'Password123!';
const WAIT = { timeout: 20_000, interval: 200 };
const emailFor = (name: string) => `${name}@${EMAIL_DOMAIN}`;

describe('Email verification (e2e)', () => {
  let app: INestApplication<App>;
  let worker: TestingModule;
  let prisma: PrismaService;
  let mails: MailMessage[];

  const http = () => request(app.getHttpServer());

  const register = async (name: string) => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({ email: emailFor(name), password: PASSWORD, name })
      .expect(201);
    return {
      id: res.body.user.id as string,
      auth: { Authorization: `Bearer ${res.body.accessToken as string}` },
    };
  };

  const mailsTo = (name: string) =>
    mails.filter((mail) => mail.to === emailFor(name));

  const nextToken = async (name: string, count = 1): Promise<string> => {
    await vi.waitFor(() => expect(mailsTo(name)).toHaveLength(count), WAIT);
    const link = /https?:\/\/\S+/.exec(mailsTo(name)[count - 1].text)![0];
    return new URL(link).searchParams.get('token')!;
  };

  const verify = (token: string) =>
    http().post('/api/v1/auth/verify-email').send({ token });

  const isVerified = async (id: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { id } })).emailVerified;

  const cleanup = () =>
    prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanup();
    const redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    const throttled = await redis.keys(`${THROTTLE_KEY_PREFIX}:*`);
    if (throttled.length > 0) await redis.del(...throttled);

    worker = await createTestWorker();
    mails = [];
    const mailer = worker.get<Mailer>(DI_TOKEN.MAILER);
    vi.spyOn(mailer, 'send').mockImplementation((message) => {
      mails.push(message);
      return Promise.resolve();
    });
  });

  afterAll(async () => {
    await worker?.close();
    await cleanup();
    await app.close();
  });

  it('mails a link after registration and verifies the email once', async () => {
    const user = await register('alice');
    expect(await isVerified(user.id)).toBe(false);

    const token = await nextToken('alice');
    const stored = await prisma.emailVerificationToken.findUniqueOrThrow({
      where: { userId: user.id },
    });
    expect(stored.tokenHash).not.toBe(token);

    await verify(token).expect(204);
    expect(await isVerified(user.id)).toBe(true);

    const reused = await verify(token).expect(422);
    expect(reused.body.code).toBe(ERROR_CODE.EMAIL_VERIFICATION_TOKEN_INVALID);

    const me = await http().get('/api/v1/users/me').set(user.auth).expect(200);
    expect(me.body.emailVerified).toBe(true);

    const resend = await http()
      .post('/api/v1/auth/verify-email/resend')
      .set(user.auth)
      .expect(409);
    expect(resend.body.code).toBe(ERROR_CODE.EMAIL_ALREADY_VERIFIED);
  });

  it('rejects an expired link', async () => {
    const user = await register('bob');
    const token = await nextToken('bob');
    await prisma.emailVerificationToken.update({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    const res = await verify(token).expect(422);
    expect(res.body.code).toBe(ERROR_CODE.EMAIL_VERIFICATION_TOKEN_INVALID);
    expect(await isVerified(user.id)).toBe(false);
  });

  it('replaces the previous link when a new one is requested', async () => {
    const user = await register('carol');
    const first = await nextToken('carol');

    await http()
      .post('/api/v1/auth/verify-email/resend')
      .set(user.auth)
      .expect(204);
    const second = await nextToken('carol', 2);

    await verify(first).expect(422);
    await verify(second).expect(204);
    expect(await isVerified(user.id)).toBe(true);
  });

  it('requires a session to resend and validates the token body', async () => {
    await http().post('/api/v1/auth/verify-email/resend').expect(401);
    await http()
      .post('/api/v1/auth/verify-email')
      .send({ token: '' })
      .expect(400);
  });

  it('sends one email when the same event is delivered twice', async () => {
    const user = await register('dave');
    await nextToken('dave');
    const row = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateId: user.id,
        eventType: 'user.email_verification_requested',
      },
    });
    const event = {
      id: row.id,
      type: row.eventType,
      aggregateType: row.aggregateType,
      aggregateId: row.aggregateId,
      aggregateVersion: row.aggregateVersion,
      payload: row.payload,
      correlationId: row.correlationId,
      occurredAt: row.createdAt.toISOString(),
    } as DomainEvent;

    await worker.get(EmailVerificationHandler).handle(event as never);

    expect(mailsTo('dave')).toHaveLength(1);
  });

  it('keeps the password of a verified account when Google signs in with the same email', async () => {
    const user = await register('erin');
    await verify(await nextToken('erin')).expect(204);

    await app.get(GoogleAuthService).resolveUser({
      providerUserId: `google-${user.id}`,
      email: emailFor('erin'),
      emailVerified: true,
      name: 'Erin',
    });

    await http()
      .post('/api/v1/auth/login')
      .send({ email: emailFor('erin'), password: PASSWORD })
      .expect(200);
  });
});
