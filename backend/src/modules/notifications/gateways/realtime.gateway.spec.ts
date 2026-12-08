import { ERROR_CODE, ROLE, WS_LIMITS } from '#common/constants/index.js';
import { EntityNotFoundException } from '#common/exceptions/app.exception.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { TokenService } from '#modules/auth/services/token.service.js';
import type { RealtimeSnapshotsService } from '../services/realtime-snapshots.service.js';
import { RealtimeGateway } from './realtime.gateway.js';

const PRODUCT_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

function setup() {
  const tokens = {
    verifyAccessToken: vi.fn().mockResolvedValue({
      id: 'seller',
      email: 's@example.com',
      roles: [ROLE.CUSTOMER, ROLE.SELLER],
    }),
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
  gateway.afterInit({
    use: (fn: typeof middleware) => {
      middleware = fn;
    },
  } as never);
  const socket = (handshake: object = { auth: {}, headers: {} }) => ({
    handshake,
    data: {} as Record<string, unknown>,
    join: vi.fn().mockResolvedValue(undefined),
    leave: vi.fn().mockResolvedValue(undefined),
  });
  const handshake = (client: ReturnType<typeof socket>) =>
    new Promise<Error | undefined>((resolve) => middleware(client, resolve));
  return { gateway, tokens, snapshots, socket, handshake };
}

describe('RealtimeGateway', () => {
  it('lets anonymous clients connect without private rooms', async () => {
    const { gateway, socket, handshake, tokens } = setup();
    const client = socket();
    expect(await handshake(client)).toBeUndefined();
    await gateway.handleConnection(client as never);
    expect(tokens.verifyAccessToken).not.toHaveBeenCalled();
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
    expect(tokens.verifyAccessToken).toHaveBeenCalledWith('abc');
    expect(client.join.mock.calls).toEqual([
      ['user:seller'],
      ['seller:seller'],
    ]);
  });

  it('refuses the handshake with an invalid token', async () => {
    const { socket, handshake, tokens } = setup();
    tokens.verifyAccessToken.mockRejectedValue(new Error('bad'));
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
});
