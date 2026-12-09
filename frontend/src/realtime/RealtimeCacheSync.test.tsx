import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@/constants/roles';
import { SellerDashboardPage } from '@/pages/seller/SellerDashboardPage';
import { cartApi } from '@/store/api/cart.api';
import { sellerApi } from '@/store/api/seller.api';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { salesChart } from '@/stories/sales';
import { fakeRealtime } from '@/test/fake-realtime';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { SellerDashboard } from '@/types/seller';
import { RealtimeCacheSync } from './RealtimeCacheSync';

const LOT = '55555555-5555-4555-8555-555555555555';

const dashboard = (): SellerDashboard => ({
  period: { from: '2026-11-09', to: '2026-12-09' },
  sales: {
    ordersCount: 0,
    unitsSold: 0,
    grossAmount: 0,
    refundedAmount: 0,
    netAmount: 0,
    commissionAmount: 0,
  },
  earnings: 0,
  ordersByStatus: {},
  activeAuctions: [
    {
      productId: LOT,
      title: 'Годинник',
      status: 'ACTIVE',
      currentPrice: 10000,
      bidsCount: 1,
      leadingBidderId: 'buyer-1',
      endsAt: '2026-12-10T10:00:00.000Z',
    },
  ],
  topProducts: [],
});

function serve() {
  return mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/sales-chart')) return json(200, salesChart());
    if (pathname.endsWith('/dashboard')) return json(200, dashboard());
    return json(200, { items: [], meta: { total: 0, limit: 20, offset: 0 } });
  });
}

const callsTo = (calls: Request[], suffix: string) =>
  calls.filter((request) => new URL(request.url).pathname.endsWith(suffix));

const message = (event: string, data: Record<string, unknown>) => ({
  id: `${event}-${Math.random()}`,
  type: event,
  version: 2,
  occurredAt: '',
  data,
});

function renderDashboard() {
  const realtime = fakeRealtime();
  const view = renderWithProviders(
    <>
      <RealtimeCacheSync />
      <SellerDashboardPage />
    </>,
    {
      realtime: realtime.client,
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
        ROLE.CUSTOMER,
        ROLE.SELLER,
      ]),
    },
  );
  return { realtime, ...view };
}

describe('RealtimeCacheSync', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows new bids on the seller dashboard without a refetch', async () => {
    const calls = serve();
    const { realtime } = renderDashboard();
    expect(await screen.findByText(/Ставок: 1/)).toBeInTheDocument();

    act(() =>
      realtime.emit(
        'auction.updated',
        message('auction.updated', {
          productId: LOT,
          status: 'ACTIVE',
          currentPrice: 15000,
          bidsCount: 2,
        }),
      ),
    );

    expect(screen.getByText(/Ставок: 2/)).toBeInTheDocument();
    expect(screen.getByText(/150\s₴/)).toBeInTheDocument();
    expect(callsTo(calls, '/dashboard')).toHaveLength(1);
  });

  it('reloads the dashboard when a lot ends', async () => {
    const calls = serve();
    const { realtime } = renderDashboard();
    await screen.findByText(/Ставок: 1/);

    act(() =>
      realtime.emit(
        'auction.updated',
        message('auction.updated', { productId: LOT, status: 'UNSOLD' }),
      ),
    );

    await vi.waitFor(() =>
      expect(callsTo(calls, '/dashboard')).toHaveLength(2),
    );
  });

  it('reloads the seller product list when stock changes', async () => {
    const calls = serve();
    const { realtime, store } = renderDashboard();
    await screen.findByText(/Ставок: 1/);
    const subscription = store.dispatch(
      sellerApi.endpoints.getSellerProducts.initiate({ limit: 20, offset: 0 }),
    );
    await subscription;

    act(() =>
      realtime.emit(
        'stock.updated',
        message('stock.updated', { productId: LOT, stock: 3 }),
      ),
    );

    await vi.waitFor(() =>
      expect(callsTo(calls, '/seller/products')).toHaveLength(2),
    );
    expect(callsTo(calls, '/dashboard')).toHaveLength(1);
    subscription.unsubscribe();
  });

  it('reloads the cart when the server puts items back after a failed payment', async () => {
    const calls = serve();
    const { realtime, store } = renderDashboard();
    await screen.findByText(/Ставок: 1/);
    const subscription = store.dispatch(cartApi.endpoints.getCart.initiate());
    await subscription;
    expect(callsTo(calls, '/cart')).toHaveLength(1);

    act(() =>
      realtime.emit(
        'cart.updated',
        message('cart.updated', { cartId: 'cart-1', productIds: [LOT] }),
      ),
    );

    await vi.waitFor(() => expect(callsTo(calls, '/cart')).toHaveLength(2));
    expect(callsTo(calls, '/dashboard')).toHaveLength(1);
    subscription.unsubscribe();
  });
});
