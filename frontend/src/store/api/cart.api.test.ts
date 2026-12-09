import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '@/store';
import { sessionStarted } from '@/store/slices/auth.slice';
import { authResponse, cart } from '@/test/fixtures';
import { json } from '@/test/server';
import { findLine } from '@/utils/cart';
import { cartApi } from './cart.api';

const LAMP = '11111111-1111-4111-8111-111111111111';

function deferredServer() {
  const pending: ((response: Response) => void)[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((request: Request) =>
      request.method === 'GET'
        ? Promise.resolve(json(200, cart()))
        : new Promise<Response>((resolve) => pending.push(resolve)),
    ),
  );
  return pending;
}

async function loadedStore() {
  const store = createAppStore();
  store.dispatch(sessionStarted(authResponse()));
  await store.dispatch(cartApi.endpoints.getCart.initiate());
  return store;
}

const lampQuantity = (store: Awaited<ReturnType<typeof loadedStore>>) =>
  findLine(cartApi.endpoints.getCart.select()(store.getState()).data, LAMP)
    ?.quantity;

describe('cart optimistic updates', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the change immediately and keeps the server result', async () => {
    const pending = deferredServer();
    const store = await loadedStore();
    const request = store.dispatch(
      cartApi.endpoints.setCartItem.initiate({ productId: LAMP, quantity: 4 }),
    );
    expect(lampQuantity(store)).toBe(4);
    const confirmed = cart();
    findLine(confirmed, LAMP)!.quantity = 4;
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0](json(200, confirmed));
    await request;
    expect(lampQuantity(store)).toBe(4);
  });

  it('rolls back when the server rejects the change', async () => {
    const pending = deferredServer();
    const store = await loadedStore();
    const request = store.dispatch(
      cartApi.endpoints.setCartItem.initiate({ productId: LAMP, quantity: 9 }),
    );
    expect(lampQuantity(store)).toBe(9);
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0](
      json(409, { statusCode: 409, code: 'OUT_OF_STOCK', message: 'x' }),
    );
    await request;
    expect(lampQuantity(store)).toBe(2);
  });

  it('ignores stale responses while newer changes are in flight', async () => {
    const pending = deferredServer();
    const store = await loadedStore();
    const first = store.dispatch(
      cartApi.endpoints.setCartItem.initiate({ productId: LAMP, quantity: 3 }),
    );
    const second = store.dispatch(
      cartApi.endpoints.setCartItem.initiate({ productId: LAMP, quantity: 4 }),
    );
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    const three = cart();
    findLine(three, LAMP)!.quantity = 3;
    pending[0](json(200, three));
    await first;
    expect(lampQuantity(store)).toBe(4);
    const four = cart();
    findLine(four, LAMP)!.quantity = 4;
    pending[1](json(200, four));
    await second;
    expect(lampQuantity(store)).toBe(4);
  });
});
