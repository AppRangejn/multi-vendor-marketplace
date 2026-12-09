import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONNECTION_STATUS,
  WS_CHANNEL,
  WS_SERVER_EVENT,
} from '@/constants/realtime';
import { createAppStore } from '@/store';
import { sessionEnded, sessionStarted } from '@/store/slices/auth.slice';
import { FakeSocket } from '@/test/fake-socket';
import { authResponse } from '@/test/fixtures';
import { json, mockServer } from '@/test/server';
import { RealtimeClient } from './client';

const PRODUCT = '11111111-1111-4111-8111-111111111111';
const key = { channel: WS_CHANNEL.PRODUCT, id: PRODUCT };

const message = (id: string, version: number, stock: number) => ({
  id,
  type: 'product.stock_changed',
  version,
  occurredAt: '2026-12-08T00:00:00.000Z',
  data: { productId: PRODUCT, stock, available: true },
});

let snapshotVersion = 1;
const respond = (event: string) => {
  if (event === 'subscribe') {
    return {
      ok: true,
      room: `product:${PRODUCT}`,
      snapshot: {
        productId: PRODUCT,
        stock: 10 - snapshotVersion,
        version: snapshotVersion,
      },
      serverTime: '',
    };
  }
  if (event === 'authenticate')
    return { ok: true, userId: 'user-1', expiresAt: '', serverTime: '' };
  return { ok: true };
};

function setup({ signedIn = true } = {}) {
  const store = createAppStore();
  const sockets: FakeSocket[] = [];
  const client = new RealtimeClient(store, (auth) => {
    const socket = new FakeSocket(auth, respond);
    sockets.push(socket);
    return socket.asSocket();
  });
  if (signedIn) store.dispatch(sessionStarted(authResponse('token-1')));
  else store.dispatch(sessionEnded());
  client.start();
  return { store, client, sockets, socket: () => sockets[sockets.length - 1] };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('RealtimeClient', () => {
  beforeEach(() => {
    snapshotVersion = 1;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('waits for the session to be known before connecting', () => {
    const store = createAppStore();
    const sockets: FakeSocket[] = [];
    const client = new RealtimeClient(store, (auth) => {
      const socket = new FakeSocket(auth, respond);
      sockets.push(socket);
      return socket.asSocket();
    });
    client.start();
    expect(sockets).toHaveLength(0);
    store.dispatch(sessionEnded());
    expect(sockets).toHaveLength(1);
    expect(sockets[0].handshake()).toEqual({});
    client.stop();
  });

  it('sends the access token in the handshake', () => {
    const { socket, client } = setup();
    expect(socket().handshake()).toEqual({ token: 'token-1' });
    expect(socket().connectCalls).toBe(1);
    client.stop();
  });

  it('delivers the snapshot, then only fresh and newer updates', async () => {
    const { socket, client } = setup({ signedIn: false });
    const onSnapshot = vi.fn();
    const onUpdate = vi.fn();
    client.subscribe(key, { onSnapshot, onUpdate });
    socket().serverAccepts();
    await flush();
    expect(onSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ version: 1, stock: 9 }),
    );

    socket().push(WS_SERVER_EVENT.STOCK_UPDATED, message('e-2', 2, 8));
    socket().push(WS_SERVER_EVENT.STOCK_UPDATED, message('e-2', 2, 8));
    socket().push(WS_SERVER_EVENT.STOCK_UPDATED, message('e-old', 1, 9));
    socket().push(WS_SERVER_EVENT.STOCK_UPDATED, message('e-3', 3, 7));
    expect(onUpdate.mock.calls.map(([m]) => (m as { id: string }).id)).toEqual([
      'e-2',
      'e-3',
    ]);
    client.stop();
  });

  it('delivers different events that share a domain event id', async () => {
    const { socket, client } = setup();
    const onUpdate = vi.fn();
    const onNotification = vi.fn();
    client.subscribe(key, { onUpdate });
    client.on(WS_SERVER_EVENT.NOTIFICATION, onNotification);
    socket().serverAccepts();
    await flush();
    socket().push(WS_SERVER_EVENT.STOCK_UPDATED, message('shared', 2, 8));
    socket().push(WS_SERVER_EVENT.NOTIFICATION, {
      ...message('shared', 2, 8),
      data: { kind: 'auction.outbid' },
    });
    socket().push(WS_SERVER_EVENT.NOTIFICATION, {
      ...message('shared', 2, 8),
      data: { kind: 'auction.outbid' },
    });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onNotification).toHaveBeenCalledTimes(1);
    client.stop();
  });

  it('resubscribes and resyncs after a reconnect', async () => {
    const { socket, client, store } = setup({ signedIn: false });
    const onSnapshot = vi.fn();
    client.subscribe(key, { onSnapshot });
    socket().serverAccepts();
    await flush();

    socket().serverDrops();
    expect(store.getState().realtime.status).toBe(
      CONNECTION_STATUS.RECONNECTING,
    );

    snapshotVersion = 5;
    socket().serverAccepts();
    await flush();
    expect(store.getState().realtime.status).toBe(CONNECTION_STATUS.CONNECTED);
    expect(socket().sent('subscribe')).toHaveLength(2);
    expect(onSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({ version: 5 }),
    );

    const onUpdate = vi.fn();
    client.subscribe(key, { onUpdate });
    await flush();
    socket().push(WS_SERVER_EVENT.STOCK_UPDATED, message('stale', 4, 6));
    expect(onUpdate).not.toHaveBeenCalled();
    client.stop();
  });

  it('reconnects after the server closes the connection', () => {
    const { socket, client } = setup();
    socket().serverAccepts();
    socket().serverDrops('io server disconnect');
    expect(socket().connectCalls).toBe(2);
    client.stop();
  });

  it('unsubscribes when the last listener leaves', async () => {
    const { socket, client } = setup({ signedIn: false });
    socket().serverAccepts();
    const first = client.subscribe(key, {});
    const second = client.subscribe(key, {});
    await flush();
    first();
    expect(socket().sent('unsubscribe')).toHaveLength(0);
    second();
    expect(socket().sent('unsubscribe')).toEqual([key]);
    client.stop();
  });

  it('re-authenticates the live connection when the token rotates', async () => {
    const { socket, client, store } = setup();
    socket().serverAccepts();
    store.dispatch(sessionStarted(authResponse('token-2')));
    await flush();
    expect(socket().sent('authenticate')).toEqual([{ token: 'token-2' }]);
    client.stop();
  });

  it('opens a fresh anonymous connection after logout', () => {
    const { sockets, client, store } = setup();
    sockets[0].serverAccepts();
    store.dispatch(sessionEnded());
    expect(sockets).toHaveLength(2);
    expect(sockets[0].connected).toBe(false);
    expect(sockets[1].handshake()).toEqual({});
    client.stop();
  });

  it('refreshes the session when it expires on the socket', async () => {
    mockServer(() => json(200, authResponse('token-2')));
    const { socket, client } = setup();
    socket().serverAccepts();
    socket().push(WS_SERVER_EVENT.SESSION_EXPIRED, {
      code: 'ACCESS_TOKEN_INVALID',
    });
    await waitFor(() =>
      expect(socket().sent('authenticate')).toEqual([{ token: 'token-2' }]),
    );
    client.stop();
  });

  it('refreshes roles when the seller application is approved', async () => {
    const approved = authResponse('token-seller');
    approved.user.roles = ['CUSTOMER', 'SELLER'];
    mockServer(() => json(200, approved));
    const { socket, client, store } = setup();
    const onNotification = vi.fn();
    client.on(WS_SERVER_EVENT.NOTIFICATION, onNotification);
    socket().serverAccepts();
    socket().push(WS_SERVER_EVENT.NOTIFICATION, {
      id: 'n-1',
      type: 'seller.approved',
      version: 2,
      occurredAt: '',
      data: { kind: 'seller.approved', rolesChanged: true },
    });
    await waitFor(() =>
      expect(store.getState().auth.user?.roles).toContain('SELLER'),
    );
    expect(socket().sent('authenticate')).toEqual([{ token: 'token-seller' }]);
    expect(onNotification).toHaveBeenCalledTimes(1);
    client.stop();
  });

  it('refreshes and retries when the handshake token is rejected', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockServer(() => json(200, authResponse('token-2')));
    const { socket, client } = setup();
    socket().serverRejects('ACCESS_TOKEN_INVALID');
    await waitFor(() => expect(socket().connectCalls).toBe(2), {
      timeout: 3000,
    });
    expect(socket().handshake()).toEqual({ token: 'token-2' });
    vi.useRealTimers();
    client.stop();
  });
});
