import { describe, expect, it } from 'vitest';
import type { SellerDashboard } from '@/types/seller';
import { applyAuctionUpdate } from './seller-dashboard';

const LOT = 'lot-1';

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

describe('applyAuctionUpdate', () => {
  it('updates the price and bids of an active lot in place', () => {
    const current = dashboard();
    const refetch = applyAuctionUpdate(current, {
      productId: LOT,
      status: 'ACTIVE',
      currentPrice: 12000,
      bidsCount: 2,
      leadingBidderId: 'buyer-2',
      endsAt: '2026-12-10T10:05:00.000Z',
    });
    expect(refetch).toBe(false);
    expect(current.activeAuctions[0]).toMatchObject({
      currentPrice: 12000,
      bidsCount: 2,
      leadingBidderId: 'buyer-2',
      endsAt: '2026-12-10T10:05:00.000Z',
    });
  });

  it('drops a finished lot and asks for a refetch', () => {
    const current = dashboard();
    expect(
      applyAuctionUpdate(current, { productId: LOT, status: 'UNSOLD' }),
    ).toBe(true);
    expect(current.activeAuctions).toEqual([]);
  });

  it('asks for a refetch when a new lot becomes active', () => {
    expect(
      applyAuctionUpdate(dashboard(), { productId: 'lot-2', status: 'ACTIVE' }),
    ).toBe(true);
  });

  it('ignores lots that are neither listed nor active', () => {
    expect(
      applyAuctionUpdate(dashboard(), { productId: 'lot-2', status: 'SOLD' }),
    ).toBe(false);
  });
});
