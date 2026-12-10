import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  COOKIE,
  ERROR_CODE,
  THROTTLE,
  WS_CLIENT_EVENT,
  WS_NAMESPACE,
  WS_ROOM,
  WS_SERVER_EVENT,
} from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { RealtimePublisher } from '../../src/infrastructure/realtime/realtime.publisher.js';
import { createTestApp, resetThrottle } from '../utils/create-test-app.js';

const EMAIL_DOMAIN = 'password.e2e.test';
const PASSWORD = 'Password123!';
const NEW_PASSWORD = 'NewPassword456!';
const emailFor = (name: string) => `${name}@${EMAIL_DOMAIN}`;

const refreshCookieOf = (res: request.Response): string | undefined => {
  const header = res.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(header) ? (header as string[]) : [];
  return cookies
    .find((cookie) => cookie.startsWith(`${COOKIE.REFRESH_TOKEN}=`))
    ?.split(';')[0];
};

interface Session {
  id: string;
  auth: { Authorization: string };
  cookie: string;
}

describe('Password change (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let url: string;
  const sockets: Socket[] = [];

  const http = () => request(app.getHttpServer());

  const sessionOf = (res: request.Response): Session => ({
    id: res.body.user.id as string,
    auth: { Authorization: `Bearer ${res.body.accessToken as string}` },
    cookie: refreshCookieOf(res)!,
  });

  const register = async (name: string) =>
    sessionOf(
      await http()
        .post('/api/v1/auth/register')
        .send({ email: emailFor(name), password: PASSWORD, name })
        .expect(201),
    );

  const login = (name: string, password: string) =>
    http()
      .post('/api/v1/auth/login')
      .send({ email: emailFor(name), password });

  const refresh = (cookie: string) =>
    http().post('/api/v1/auth/refresh').set('Cookie', cookie);

  const changePassword = (session: Session, body: object) =>
    http().post('/api/v1/users/me/password').set(session.auth).send(body);

  const bearerOf = (session: Session) =>
    session.auth.Authorization.slice('Bearer '.length);

  const connect = async (session: Session) => {
    const socket = io(`${url}${WS_NAMESPACE}`, {
      auth: { token: bearerOf(session) },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return socket;
  };

  const notifications = (socket: Socket) => {
    const received: string[] = [];
    socket.on(WS_SERVER_EVENT.NOTIFICATION, (message: { id: string }) =>
      received.push(message.id),
    );
    return received;
  };

  const notify = (userId: string, id: string) =>
    app.get(RealtimePublisher).publish([
      {
        rooms: [WS_ROOM.user(userId)],
        event: WS_SERVER_EVENT.NOTIFICATION,
        message: {
          id,
          type: 'e2e.probe',
          version: 1,
          occurredAt: new Date().toISOString(),
          data: {},
        },
      },
    ]);

  const cleanup = () =>
    prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    url = await app.getUrl();
    prisma = app.get(PrismaService);
    await cleanup();
  });

  beforeEach(() => resetThrottle(app));

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await resetThrottle(app);
    await cleanup();
    await app.close();
  });

  it('changes the password, keeps the caller signed in and signs out other sessions', async () => {
    const current = await register('alice');
    const other = sessionOf(await login('alice', PASSWORD).expect(200));

    const res = await changePassword(current, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    }).expect(200);
    expect(res.body.user).toMatchObject({ id: current.id, hasPassword: true });
    expect(res.body.accessToken).toEqual(expect.any(String));
    const fresh = refreshCookieOf(res)!;
    expect(fresh).not.toBe(current.cookie);

    await refresh(current.cookie).expect(401);
    await refresh(other.cookie).expect(401);
    await refresh(fresh).expect(200);

    await login('alice', PASSWORD).expect(401);
    await login('alice', NEW_PASSWORD).expect(200);
  });

  it('rejects access tokens issued before the change right away', async () => {
    const current = await register('frank');
    const other = sessionOf(await login('frank', PASSWORD).expect(200));
    await http().get('/api/v1/users/me').set(other.auth).expect(200);

    const res = await changePassword(current, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    }).expect(200);

    for (const stale of [current, other]) {
      const denied = await http()
        .get('/api/v1/users/me')
        .set(stale.auth)
        .expect(401);
      expect(denied.body.code).toBe(ERROR_CODE.ACCESS_TOKEN_INVALID);
    }
    await http().get('/api/v1/users/me').set(sessionOf(res).auth).expect(200);
  });

  it('stops private realtime pushes to connections opened with an old token', async () => {
    const current = await register('grace');
    const other = sessionOf(await login('grace', PASSWORD).expect(200));
    const staleSocket = await connect(other);
    const currentSocket = await connect(current);
    const staleInbox = notifications(staleSocket);
    const currentInbox = notifications(currentSocket);

    notify(current.id, 'before');
    await vi.waitFor(() => {
      expect(staleInbox).toEqual(['before']);
      expect(currentInbox).toEqual(['before']);
    });

    const fresh = sessionOf(
      await changePassword(current, {
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      }).expect(200),
    );
    const ack = (await currentSocket.emitWithAck(WS_CLIENT_EVENT.AUTHENTICATE, {
      token: bearerOf(fresh),
    })) as { ok: boolean };
    expect(ack.ok).toBe(true);

    const staleAck = (await staleSocket.emitWithAck(
      WS_CLIENT_EVENT.AUTHENTICATE,
      { token: bearerOf(other) },
    )) as { ok: boolean; error?: { code: string } };
    expect(staleAck).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.ACCESS_TOKEN_INVALID },
    });

    notify(current.id, 'after');
    await vi.waitFor(() => expect(currentInbox).toEqual(['before', 'after']));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(staleInbox).toEqual(['before']);
    expect(staleSocket.connected).toBe(true);

    await expect(connect(other)).rejects.toMatchObject({
      data: { code: ERROR_CODE.ACCESS_TOKEN_INVALID },
    });
  });

  it('rejects a missing or wrong current password and changes nothing', async () => {
    const session = await register('bob');

    const missing = await changePassword(session, {
      newPassword: NEW_PASSWORD,
    }).expect(422);
    expect(missing.body.code).toBe(ERROR_CODE.CURRENT_PASSWORD_INVALID);

    const wrong = await changePassword(session, {
      currentPassword: 'not-my-password',
      newPassword: NEW_PASSWORD,
    }).expect(422);
    expect(wrong.body.code).toBe(ERROR_CODE.CURRENT_PASSWORD_INVALID);

    await refresh(session.cookie).expect(200);
    await login('bob', PASSWORD).expect(200);
  });

  it('lets an account without a password set one without the current password', async () => {
    const session = await register('carol');
    await prisma.user.update({
      where: { id: session.id },
      data: { passwordHash: null, emailVerified: true },
    });
    const me = await http()
      .get('/api/v1/users/me')
      .set(session.auth)
      .expect(200);
    expect(me.body.hasPassword).toBe(false);

    const res = await changePassword(session, {
      currentPassword: 'ignored',
      newPassword: NEW_PASSWORD,
    }).expect(200);
    expect(res.body.user.hasPassword).toBe(true);
    await login('carol', NEW_PASSWORD).expect(200);

    const again = await changePassword(
      { ...session, auth: sessionOf(res).auth },
      { newPassword: 'AnotherPassword789!' },
    ).expect(422);
    expect(again.body.code).toBe(ERROR_CODE.CURRENT_PASSWORD_INVALID);
  });

  it('validates input and requires authentication', async () => {
    const session = await register('dave');
    await changePassword(session, {
      currentPassword: PASSWORD,
      newPassword: 'short',
    }).expect(400);
    await http()
      .post('/api/v1/users/me/password')
      .send({ newPassword: NEW_PASSWORD })
      .expect(401);
  });

  it('throttles repeated attempts per user', async () => {
    const session = await register('erin');
    for (let i = 0; i < THROTTLE.PASSWORD_CHANGE.limit; i += 1) {
      await changePassword(session, {
        currentPassword: 'guess',
        newPassword: NEW_PASSWORD,
      }).expect(422);
    }
    await changePassword(session, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    }).expect(429);
  });
});
