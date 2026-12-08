import { DOMAIN_EVENT, type DomainEventType } from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import type { AnalyticsRepository } from '../repositories/analytics.repository.js';
import { AnalyticsProjectionService } from './analytics-projection.service.js';

const tx = {} as never;
const event = (
  type: DomainEventType,
  payload: Record<string, unknown>,
): DomainEvent => ({
  id: 'e-1',
  type,
  aggregateType: 'order',
  aggregateId: 'a-1',
  aggregateVersion: 1,
  payload,
  correlationId: null,
  occurredAt: '2026-12-07T23:59:59.000Z',
});

function setup(hasAuctionWin = false) {
  const repo = {
    addFunnel: vi.fn().mockResolvedValue(undefined),
    addSellerSales: vi.fn().mockResolvedValue(undefined),
    addProductSales: vi.fn().mockResolvedValue(undefined),
    orderHasAuctionWin: vi.fn().mockResolvedValue(hasAuctionWin),
  };
  return {
    repo,
    service: new AnalyticsProjectionService(
      repo as unknown as AnalyticsRepository,
    ),
  };
}

describe('AnalyticsProjectionService', () => {
  it('counts the cart funnel on the UTC day of the event', async () => {
    const { service, repo } = setup();
    await service.project(event(DOMAIN_EVENT.CART_CREATED, {}), tx);
    await service.project(
      event(DOMAIN_EVENT.ORDER_PLACED, { source: 'CART' }),
      tx,
    );
    await service.project(
      event(DOMAIN_EVENT.PAYMENT_CAPTURED, { orderId: 'o-1' }),
      tx,
    );
    expect(repo.addFunnel.mock.calls).toEqual([
      ['2026-12-07', { cartsCreated: 1 }, tx],
      ['2026-12-07', { ordersPlaced: 1 }, tx],
      ['2026-12-07', { ordersPaid: 1 }, tx],
    ]);
  });

  it('keeps auction wins out of the cart funnel', async () => {
    const { service, repo } = setup(true);
    await service.project(
      event(DOMAIN_EVENT.ORDER_PLACED, { source: 'AUCTION' }),
      tx,
    );
    await service.project(
      event(DOMAIN_EVENT.PAYMENT_CAPTURED, { orderId: 'o-1' }),
      tx,
    );
    expect(repo.addFunnel).not.toHaveBeenCalled();
  });

  it('books a paid seller order for the seller and each product', async () => {
    const { service, repo } = setup();
    await service.project(
      event(DOMAIN_EVENT.SELLER_ORDER_CREATED, {
        sellerId: 'seller',
        subtotal: 3_500,
        commissionAmount: 350,
        items: [
          { productId: 'p-1', quantity: 2, amount: 3_000 },
          { productId: 'p-2', quantity: 1, amount: 500 },
        ],
      }),
      tx,
    );
    expect(repo.addSellerSales).toHaveBeenCalledWith(
      '2026-12-07',
      'seller',
      {
        ordersCount: 1,
        unitsSold: 3,
        grossAmount: 3_500,
        commissionAmount: 350,
      },
      tx,
    );
    expect(repo.addProductSales.mock.calls.map((c) => [c[1], c[3]])).toEqual([
      ['p-1', { unitsSold: 2, grossAmount: 3_000 }],
      ['p-2', { unitsSold: 1, grossAmount: 500 }],
    ]);
  });

  it('subtracts refunds and reversed commission', async () => {
    const { service, repo } = setup();
    await service.project(
      event(DOMAIN_EVENT.SELLER_ORDER_REFUNDED, {
        sellerId: 'seller',
        amount: 1_500,
        commissionReversal: 150,
        items: [{ productId: 'p-1', quantity: 1, amount: 1_500 }],
      }),
      tx,
    );
    expect(repo.addSellerSales).toHaveBeenCalledWith(
      '2026-12-07',
      'seller',
      { refundedAmount: 1_500, commissionAmount: -150 },
      tx,
    );
    expect(repo.addProductSales).toHaveBeenCalledWith(
      '2026-12-07',
      'p-1',
      'seller',
      { unitsSold: -1, grossAmount: -1_500 },
      tx,
    );
  });
});
