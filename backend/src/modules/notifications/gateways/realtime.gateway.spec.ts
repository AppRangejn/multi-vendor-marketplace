import {
  ERROR_CODE,
  ROLE,
  WS_INTERNAL_EVENT,
  WS_LIMITS,
  WS_SERVER_EVENT,
} from '#common/constants/index.js';
import { EntityNotFoundException } from '#common/exceptions/app.exception.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { TokenService } from '#modules/auth/services/token.service.js';
import type { RealtimeSnapshotsService } from '../services/realtime-snapshots.service.js';
import { RealtimeGateway } from './realtime.gateway.js';

const PRODUCT_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const SESSION_MS = 15 * 60_000;
const MAX_TIMER_DELAY_MS = 2_147_483_647;

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const session = (
  id = 'seller',
  roles = [ROLE.CUSTOMER, ROLE.SELLER],
  ttlMs = SESSION_MS,
) => ({
  user: { id, email: `${id}@example.com`, roles },
  issuedAt: new Date(),
  expiresAt: new Date(Date.now() + ttlMs),
});

function setup() {
  const tokens = {
    verifyAccessSession: vi.fn().mockImplementation(() => session()),
  };
  const snapshots = {
    snapshot: vi.fn().mockResolvedValue({ productId: PRODUCT_ID, stock: 3 }),
  };
  const metrics = { wsConnections: { inc: vi.fn(), dec: vi.fn() } };
  const gateway = new RealtimeGateway(
    tokens as unknown as TokenService,
    snapshots as unknown as RealtimeSnapshotsService,
    metrics as unknown as MetricsService,
  );
  let middleware!: (socket: unknown, next: (error?: Error) => void) => void;
  let onRevoked!: (payload: unknown) => void;
  let onOwnedPush!: (payload: unknown) => void;
  const sockets = new Map<string, unknown>();
  const rooms = new Map<string, Set<string>>();
  gateway.afterInit({
    use: (fn: typeof middleware) => {
      middleware = fn;
    },
    on: (event: string, fn: typeof onRevoked) => {
      if (event === WS_INTERNAL_EVENT.SESSIONS_REVOKED) onRevoked = fn;
      if (event === WS_INTERNAL_EVENT.OWNED_PUSH) onOwnedPush = fn;
    },
    sockets,
    adapter: { rooms },
  } as never);
  const socket = (handshake: object = { auth: {}, headers: {} }) => ({
    connected: true,
    handshake,
    data: {} as Record<string, unknown>,
    join: vi.fn().mockResolvedValue(undefined),
    leave: vi.fn().mockResolvedValue(undefined),
    emit: vi.fn(),
  });
  const handshake = (client: ReturnType<typeof socket>) =>
    new Promise<Error | undefined>((resolve) => middleware(client, resolve));
  const connect = async (id: string, issuedAt: Date) => {
    tokens.verifyAccessSession.mockResolvedValueOnce({
      ...session(),
      issuedAt,
    });
    const client = socket({ auth: { token: id }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);
    sockets.set(id, client);
    return client;
  };
  const revoke = (payload: unknown) => onRevoked(payload);
  const place = (room: string, ...ids: string[]) =>
    rooms.set(room, new Set(ids));
  const ownedPush = (payload: unknown) => onOwnedPush(payload);
  return {
    gateway,
    tokens,
    snapshots,
    socket,
    handshake,
    connect,
    revoke,
    place,
    ownedPush,
    sockets,
  };
}

describe('RealtimeGateway', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lets anonymous clients connect without private rooms', async () => {
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket();
    expect(await handshake(client)).toBeUndefined();
    await gateway.handleConnection(client as never);
    expect(tokens.verifyAccessSession).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
  });

  it('joins user and seller rooms for an authenticated seller', async () => {
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket({
      auth: {},
      headers: { authorization: 'Bearer abc' },
    });
    expect(await handshake(client)).toBeUndefined();
    await gateway.handleConnection(client as never);
    expect(tokens.verifyAccessSession).toHaveBeenCalledWith('abc');
    expect(client.join.mock.calls).toEqual([
      ['user:seller'],
      ['seller:seller'],
    ]);
  });

  it('refuses the handshake with an invalid token', async () => {
    const { socket, handshake, tokens } = setup();
    tokens.verifyAccessSession.mockRejectedValue(new Error('bad'));
    const error = await handshake(
      socket({ auth: { token: 'x' }, headers: {} }),
    );
    expect(error).toMatchObject({ data: { code: ERROR_CODE.UNAUTHORIZED } });
  });

  it('joins the room before reading the snapshot', async () => {
    const { gateway, socket, handshake, snapshots } = setup();
    const client = socket();
    await handshake(client);
    const order: string[] = [];
    client.join.mockImplementation(() => {
      order.push('join');
      return Promise.resolve();
    });
    snapshots.snapshot.mockImplementation(() => {
      order.push('snapshot');
      return Promise.resolve({ stock: 3 });
    });
    const ack = await gateway.subscribe(client as never, {
      channel: 'product',
      id: PRODUCT_ID,
    });
    expect(order).toEqual(['join', 'snapshot']);
    expect(ack).toMatchObject({
      ok: true,
      room: `product:${PRODUCT_ID}`,
      snapshot: { stock: 3 },
    });
  });

  it('rejects malformed subscriptions', async () => {
    const { gateway, socket, handshake } = setup();
    const client = socket();
    await handshake(client);
    for (const body of [
      null,
      {},
      { channel: 'user', id: PRODUCT_ID },
      { channel: 'product', id: 'nope' },
    ]) {
      expect(await gateway.subscribe(client as never, body)).toMatchObject({
        ok: false,
        error: { code: ERROR_CODE.VALIDATION_FAILED },
      });
    }
    expect(client.join).not.toHaveBeenCalled();
  });

  it('leaves the room when the target is not visible', async () => {
    const { gateway, socket, handshake, snapshots } = setup();
    const client = socket();
    await handshake(client);
    snapshots.snapshot.mockRejectedValue(
      new EntityNotFoundException('Auction'),
    );
    const ack = await gateway.subscribe(client as never, {
      channel: 'auction',
      id: PRODUCT_ID,
    });
    expect(ack).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.NOT_FOUND },
    });
    expect(client.leave).toHaveBeenCalledWith(`auction:${PRODUCT_ID}`);
  });

  it('caps subscriptions per connection', async () => {
    const { gateway, socket, handshake } = setup();
    const client = socket();
    await handshake(client);
    const subscriptions = client.data.subscriptions as Set<string>;
    for (let index = 0; index < WS_LIMITS.MAX_SUBSCRIPTIONS; index++) {
      subscriptions.add(`product:${index}`);
    }
    expect(
      await gateway.subscribe(client as never, {
        channel: 'product',
        id: PRODUCT_ID,
      }),
    ).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.SUBSCRIPTION_LIMIT_EXCEEDED },
    });
  });

  it('drops private rooms but keeps public subscriptions when the token expires', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);
    await gateway.subscribe(client as never, {
      channel: 'auction',
      id: PRODUCT_ID,
    });

    await vi.advanceTimersByTimeAsync(SESSION_MS);

    expect(client.leave.mock.calls).toEqual([
      ['user:seller'],
      ['seller:seller'],
    ]);
    expect(client.data.user).toBeUndefined();
    expect(client.data.subscriptions).toEqual(
      new Set([`auction:${PRODUCT_ID}`]),
    );
    expect(client.emit).toHaveBeenCalledWith(
      WS_SERVER_EVENT.SESSION_EXPIRED,
      expect.objectContaining({ code: ERROR_CODE.ACCESS_TOKEN_INVALID }),
    );
  });

  it('silently drops private rooms of sessions issued before a revocation', async () => {
    vi.useFakeTimers();
    const { connect, revoke } = setup();
    const cutoff = new Date();
    const stale = await connect('stale', new Date(cutoff.getTime() - 1));
    const fresh = await connect('fresh', cutoff);
    await stale.join.mock.results[0]?.value;

    revoke({ userId: 'seller', revokedBefore: cutoff.toISOString() });
    await vi.advanceTimersByTimeAsync(0);

    expect(stale.leave.mock.calls).toEqual([
      ['user:seller'],
      ['seller:seller'],
    ]);
    expect(stale.data.session).toBeUndefined();
    expect(stale.data.sessionTimer).toBeUndefined();
    expect(stale.emit).not.toHaveBeenCalled();
    expect(fresh.leave).not.toHaveBeenCalled();
    expect(fresh.data.session).toBeDefined();

    await vi.advanceTimersByTimeAsync(SESSION_MS);
    expect(stale.emit).not.toHaveBeenCalled();
  });

  it('ignores revocations for other users or malformed payloads', async () => {
    const { connect, revoke } = setup();
    const client = await connect('a', new Date(Date.now() - 1_000));
    revoke({ userId: 'someone-else', revokedBefore: new Date().toISOString() });
    revoke({ userId: 'seller', revokedBefore: 'not-a-date' });
    revoke(null);
    expect(client.leave).not.toHaveBeenCalled();
    expect(client.data.session).toBeDefined();
  });

  it('lets a revoked connection sign in again with a fresh token', async () => {
    const { gateway, connect, revoke, tokens } = setup();
    const client = await connect('a', new Date(Date.now() - 1_000));
    revoke({ userId: 'seller', revokedBefore: new Date().toISOString() });
    await vi.waitFor(() => expect(client.leave).toHaveBeenCalledTimes(2));
    tokens.verifyAccessSession.mockResolvedValueOnce(session());
    const ack = await gateway.reauthenticate(client as never, {
      token: 'fresh',
    });
    expect(ack).toMatchObject({ ok: true, userId: 'seller' });
    expect(client.join).toHaveBeenLastCalledWith('seller:seller');
  });

  it('tells each viewer of an auction whether the lead is theirs', async () => {
    const { connect, place, ownedPush, sockets, socket } = setup();
    const leader = await connect('leader', new Date());
    const anonymous = socket();
    anonymous.data = { subscriptions: new Set() };
    sockets.set('anonymous', anonymous);
    place('auction:lot', 'leader', 'anonymous', 'gone');
    place('seller:seller', 'leader');
    const message = {
      id: 'evt-1',
      type: 'auction.bid_placed',
      version: 3,
      occurredAt: new Date().toISOString(),
      data: { currentPrice: 1_600 },
    };

    ownedPush({
      rooms: ['auction:lot', 'seller:seller'],
      event: WS_SERVER_EVENT.AUCTION_UPDATED,
      message,
      ownerId: 'seller',
    });

    expect(leader.emit).toHaveBeenCalledTimes(1);
    expect(leader.emit).toHaveBeenCalledWith(WS_SERVER_EVENT.AUCTION_UPDATED, {
      ...message,
      data: { currentPrice: 1_600, isMine: true },
    });
    expect(anonymous.emit).toHaveBeenCalledWith(
      WS_SERVER_EVENT.AUCTION_UPDATED,
      { ...message, data: { currentPrice: 1_600, isMine: false } },
    );

    ownedPush({
      rooms: ['auction:lot'],
      event: WS_SERVER_EVENT.AUCTION_UPDATED,
      message,
      ownerId: null,
    });
    expect(leader.emit).toHaveBeenLastCalledWith(
      WS_SERVER_EVENT.AUCTION_UPDATED,
      { ...message, data: { currentPrice: 1_600, isMine: false } },
    );
  });

  it('builds subscription snapshots for the signed-in viewer', async () => {
    const { connect, gateway, snapshots } = setup();
    const client = await connect('viewer', new Date());
    await gateway.subscribe(client as never, {
      channel: 'auction',
      id: PRODUCT_ID,
    });
    expect(snapshots.snapshot).toHaveBeenCalledWith(
      'auction',
      PRODUCT_ID,
      'seller',
    );
  });

  it('extends the session when the client sends a fresh token', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);

    await vi.advanceTimersByTimeAsync(SESSION_MS - 1_000);
    tokens.verifyAccessSession.mockResolvedValueOnce(session());
    const ack = await gateway.reauthenticate(client as never, {
      token: 'fresh',
    });
    expect(ack).toMatchObject({ ok: true, userId: 'seller' });

    await vi.advanceTimersByTimeAsync(SESSION_MS - 1_000);
    expect(client.emit).not.toHaveBeenCalled();
    expect(client.data.user).toMatchObject({ id: 'seller' });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(client.emit).toHaveBeenCalledWith(
      WS_SERVER_EVENT.SESSION_EXPIRED,
      expect.any(Object),
    );
  });

  it('lets an anonymous connection sign in and join its private rooms', async () => {
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket();
    await handshake(client);
    await gateway.handleConnection(client as never);
    tokens.verifyAccessSession.mockResolvedValueOnce(
      session('buyer', [ROLE.CUSTOMER]),
    );

    const ack = await gateway.reauthenticate(client as never, { token: 't' });

    expect(ack).toMatchObject({ ok: true, userId: 'buyer' });
    expect(client.join).toHaveBeenCalledWith('user:buyer');
    expect(client.join).not.toHaveBeenCalledWith('seller:buyer');
  });

  it('leaves the seller room when a fresh token no longer has the role', async () => {
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);
    tokens.verifyAccessSession.mockResolvedValueOnce(
      session('seller', [ROLE.CUSTOMER]),
    );

    await gateway.reauthenticate(client as never, { token: 'demoted' });

    expect(client.leave).toHaveBeenCalledWith('seller:seller');
  });

  it('refuses to switch a connection to another user or accept a bad token', async () => {
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);

    tokens.verifyAccessSession.mockResolvedValueOnce(session('intruder'));
    expect(
      await gateway.reauthenticate(client as never, { token: 'other' }),
    ).toMatchObject({ ok: false, error: { code: ERROR_CODE.FORBIDDEN } });
    expect(client.data.user).toMatchObject({ id: 'seller' });

    tokens.verifyAccessSession.mockRejectedValueOnce(new Error('bad'));
    expect(
      await gateway.reauthenticate(client as never, { token: 'bad' }),
    ).toMatchObject({ ok: false, error: { code: ERROR_CODE.UNAUTHORIZED } });

    expect(await gateway.reauthenticate(client as never, {})).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.VALIDATION_FAILED },
    });
  });

  it('keeps the connection bound to its user after the session expires', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);
    await vi.advanceTimersByTimeAsync(SESSION_MS);
    expect(client.data.user).toBeUndefined();

    tokens.verifyAccessSession.mockResolvedValueOnce(session('intruder'));
    expect(
      await gateway.reauthenticate(client as never, { token: 'other' }),
    ).toMatchObject({ ok: false, error: { code: ERROR_CODE.FORBIDDEN } });
    expect(client.join).not.toHaveBeenCalledWith('user:intruder');

    tokens.verifyAccessSession.mockResolvedValueOnce(session());
    expect(
      await gateway.reauthenticate(client as never, { token: 'fresh' }),
    ).toMatchObject({ ok: true, userId: 'seller' });
  });

  it('lets the last of two interleaved authentications own the session timer', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket();
    await handshake(client);
    await gateway.handleConnection(client as never);
    const firstJoin = deferred();
    client.join.mockImplementationOnce(() => firstJoin.promise);
    tokens.verifyAccessSession
      .mockResolvedValueOnce(session('seller', undefined, 2 * SESSION_MS))
      .mockResolvedValueOnce(session('seller', undefined, SESSION_MS));

    const first = gateway.reauthenticate(client as never, { token: 'a' });
    await vi.advanceTimersByTimeAsync(0);
    const second = gateway.reauthenticate(client as never, { token: 'b' });
    await vi.advanceTimersByTimeAsync(0);
    firstJoin.resolve();

    expect(await first).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.CONFLICT },
    });
    expect(await second).toMatchObject({ ok: true });
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(SESSION_MS);
    expect(client.data.user).toBeUndefined();
    expect(client.emit).toHaveBeenCalledWith(
      WS_SERVER_EVENT.SESSION_EXPIRED,
      expect.any(Object),
    );
  });

  it('stops an expiry that a fresh authentication overtook', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);
    const leavingUserRoom = deferred();
    client.leave.mockImplementationOnce(() => leavingUserRoom.promise);

    await vi.advanceTimersByTimeAsync(SESSION_MS);
    expect(client.leave).toHaveBeenCalledWith('user:seller');

    tokens.verifyAccessSession.mockResolvedValueOnce(session());
    const ack = await gateway.reauthenticate(client as never, {
      token: 'fresh',
    });
    leavingUserRoom.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(ack).toMatchObject({ ok: true });
    expect(client.leave).not.toHaveBeenCalledWith('seller:seller');
    expect(client.emit).not.toHaveBeenCalled();
    expect(client.data.user).toMatchObject({ id: 'seller' });
    expect(vi.getTimerCount()).toBe(1);
  });

  it('arms no timer for a connection that closed while the session started', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket();
    await handshake(client);
    await gateway.handleConnection(client as never);
    const joining = deferred();
    client.join.mockImplementationOnce(() => joining.promise);
    tokens.verifyAccessSession.mockResolvedValueOnce(session());

    const ack = gateway.reauthenticate(client as never, { token: 't' });
    await vi.advanceTimersByTimeAsync(0);
    client.connected = false;
    gateway.handleDisconnect(client as never);
    joining.resolve();

    expect(await ack).toMatchObject({ ok: false });
    expect(vi.getTimerCount()).toBe(0);
    expect(client.data.sessionTimer).toBeUndefined();
  });

  it('clears the session timer on disconnect', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake } = setup();
    const client = socket({ auth: { token: 'abc' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);
    expect(vi.getTimerCount()).toBe(1);

    client.connected = false;
    gateway.handleDisconnect(client as never);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('re-arms instead of expiring a session longer than the timer limit', async () => {
    vi.useFakeTimers();
    const { gateway, socket, handshake, tokens } = setup();
    const ttlMs = 30 * 24 * 60 * 60_000;
    tokens.verifyAccessSession.mockResolvedValueOnce(
      session('seller', undefined, ttlMs),
    );
    const client = socket({ auth: { token: 'long' }, headers: {} });
    await handshake(client);
    await gateway.handleConnection(client as never);

    await vi.advanceTimersByTimeAsync(MAX_TIMER_DELAY_MS);
    expect(client.emit).not.toHaveBeenCalled();
    expect(client.data.user).toMatchObject({ id: 'seller' });
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(ttlMs - MAX_TIMER_DELAY_MS);
    expect(client.emit).toHaveBeenCalledWith(
      WS_SERVER_EVENT.SESSION_EXPIRED,
      expect.any(Object),
    );
  });
});
