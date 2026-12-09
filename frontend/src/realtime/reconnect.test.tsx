import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { AuctionPanel } from '@/components/auction/AuctionPanel';
import { ConnectionStatusBanner } from '@/components/feedback/ConnectionStatusBanner';
import { WS_SERVER_EVENT } from '@/constants/realtime';
import { ProductPage } from '@/pages/product/ProductPage';
import { createAppStore } from '@/store';
import { sessionEnded } from '@/store/slices/auth.slice';
import { FakeSocket } from '@/test/fake-socket';
import { auction, product } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import type { Auction } from '@/types/auction';
import { RealtimeClient } from './client';

const PRODUCT = '11111111-1111-4111-8111-111111111111';
const LOT = '44444444-4444-4444-8444-444444444444';

interface ServerState {
  stock: number;
  productVersion: number;
  lot: Auction;
}

function startServer(state: ServerState) {
  const calls = mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/similar')) return json(200, []);
    if (pathname.endsWith('/reviews'))
      return json(200, { items: [], meta: { total: 0, limit: 10, offset: 0 } });
    if (pathname.endsWith('/bids')) return json(200, []);
    if (pathname.includes('/auctions/')) return json(200, state.lot);
    return json(
      200,
      product({ stock: state.stock, version: state.productVersion }),
    );
  });
  const respond = (event: string, payload: unknown) => {
    if (event !== 'subscribe') return { ok: true };
    const { channel } = payload as { channel: string };
    return channel === 'auction'
      ? {
          ok: true,
          room: `auction:${LOT}`,
          snapshot: state.lot,
          serverTime: new Date().toISOString(),
        }
      : {
          ok: true,
          room: `product:${PRODUCT}`,
          snapshot: {
            productId: PRODUCT,
            stock: state.stock,
            available: true,
            version: state.productVersion,
          },
          serverTime: new Date().toISOString(),
        };
  };
  return { calls, respond };
}

function connect(respond: (event: string, payload: unknown) => unknown) {
  const store = createAppStore();
  const sockets: FakeSocket[] = [];
  const client = new RealtimeClient(store, (auth) => {
    const socket = new FakeSocket(auth, respond);
    sockets.push(socket);
    return socket.asSocket();
  });
  store.dispatch(sessionEnded());
  client.start();
  return { store, client, socket: () => sockets[sockets.length - 1] };
}

const stockMessage = (version: number, stock: number) => ({
  id: `stock-${version}`,
  type: 'product.stock_changed',
  version,
  occurredAt: new Date().toISOString(),
  data: { productId: PRODUCT, stock, available: true },
});

const banner = () => screen.queryByText(/З’єднання втрачено/);

describe('reconnect and resync', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the stock missed while offline and ignores stale pushes afterwards', async () => {
    const state: ServerState = { stock: 12, productVersion: 3, lot: auction() };
    const { calls, respond } = startServer(state);
    const { store, client, socket } = connect(respond);
    renderWithProviders(
      <>
        <ConnectionStatusBanner />
        <Routes>
          <Route path="/products/:productId" element={<ProductPage />} />
        </Routes>
      </>,
      { store, realtime: client, route: `/products/${PRODUCT}` },
    );
    act(() => socket().serverAccepts());
    expect(await screen.findByText('В наявності')).toBeInTheDocument();

    act(() => socket().push(WS_SERVER_EVENT.STOCK_UPDATED, stockMessage(4, 4)));
    expect(await screen.findByText('Залишилось 4 шт.')).toBeInTheDocument();

    act(() => socket().serverDrops());
    expect(banner()).toBeInTheDocument();
    const productLoads = () =>
      calls.filter((call) =>
        new URL(call.url).pathname.endsWith(`/products/${PRODUCT}`),
      ).length;
    const loadsBefore = productLoads();

    state.stock = 2;
    state.productVersion = 6;
    act(() => socket().serverAccepts());

    expect(await screen.findByText('Залишилось 2 шт.')).toBeInTheDocument();
    await waitFor(() => expect(banner()).toBeNull());
    await waitFor(() => expect(productLoads()).toBeGreaterThan(loadsBefore));

    act(() => socket().push(WS_SERVER_EVENT.STOCK_UPDATED, stockMessage(5, 9)));
    expect(screen.getByText('Залишилось 2 шт.')).toBeInTheDocument();
    client.stop();
  });

  it('brings an auction up to date after the connection comes back', async () => {
    const state: ServerState = {
      stock: 0,
      productVersion: 1,
      lot: auction({
        productId: LOT,
        currentPrice: 120000,
        minNextBid: 125000,
        bidsCount: 1,
        version: 2,
      }),
    };
    const { respond } = startServer(state);
    const { store, client, socket } = connect(respond);
    renderWithProviders(
      <>
        <ConnectionStatusBanner />
        <AuctionPanel productId={LOT} />
      </>,
      { store, realtime: client },
    );
    act(() => socket().serverAccepts());
    expect(await screen.findAllByText(/1\s200\s₴/)).not.toHaveLength(0);

    act(() => socket().serverDrops());
    expect(banner()).toBeInTheDocument();
    state.lot = {
      ...state.lot,
      currentPrice: 150000,
      minNextBid: 155000,
      bidsCount: 3,
      version: 5,
    };
    act(() => socket().serverAccepts());

    expect(await screen.findAllByText(/1\s500\s₴/)).not.toHaveLength(0);
    await waitFor(() => expect(banner()).toBeNull());
    expect(screen.queryByText(/1\s200\s₴/)).toBeNull();
    client.stop();
  });
});
