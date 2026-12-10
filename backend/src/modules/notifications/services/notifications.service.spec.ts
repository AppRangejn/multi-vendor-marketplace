import {
  AGGREGATE,
  DOMAIN_EVENT,
  type DomainEventType,
  NOTIFICATION_AUDIENCE,
  NOTIFICATION_KIND,
  WS_SERVER_EVENT,
} from '#common/constants/index.js';
import type {
  DomainEvent,
  EventPayload,
} from '#common/types/domain-event.interface.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import { NotificationsService } from './notifications.service.js';

const event = (
  type: DomainEventType,
  aggregateType: DomainEvent['aggregateType'],
  payload: EventPayload,
): DomainEvent => ({
  id: 'event-1',
  type,
  aggregateType,
  aggregateId: 'agg-1',
  aggregateVersion: 7,
  payload,
  correlationId: null,
  occurredAt: '2026-06-01T12:00:00.000Z',
});

function setup(customerId: string | null = 'buyer') {
  const findUnique = vi
    .fn()
    .mockResolvedValue(customerId ? { customerId } : null);
  const prisma = { order: { findUnique } } as unknown as PrismaService;
  return { service: new NotificationsService(prisma), findUnique };
}

describe('NotificationsService', () => {
  it('broadcasts stock to the product room and the owner without private fields', async () => {
    const { service } = setup();
    const [push] = await service.pushesFor(
      event(DOMAIN_EVENT.PRODUCT_STOCK_CHANGED, AGGREGATE.PRODUCT, {
        productId: 'agg-1',
        sellerId: 'seller',
        categoryId: 'cat',
        status: 'ACTIVE',
        stock: 2,
        price: 500,
        previousStock: 3,
      }),
    );
    expect(push).toEqual({
      rooms: ['product:agg-1', 'seller:seller'],
      event: WS_SERVER_EVENT.STOCK_UPDATED,
      message: {
        id: 'event-1',
        type: DOMAIN_EVENT.PRODUCT_STOCK_CHANGED,
        version: 7,
        occurredAt: '2026-06-01T12:00:00.000Z',
        data: {
          productId: 'agg-1',
          status: 'ACTIVE',
          stock: 2,
          price: 500,
          available: true,
        },
      },
    });
  });

  it('marks deleted products unavailable and ignores auction-scoped product events', async () => {
    const { service } = setup();
    const [deleted] = await service.pushesFor(
      event(DOMAIN_EVENT.PRODUCT_DELETED, AGGREGATE.PRODUCT, {
        status: 'ACTIVE',
        stock: 4,
      }),
    );
    expect(deleted.message.data).toMatchObject({ available: false });
    expect(
      await service.pushesFor(
        event(DOMAIN_EVENT.PRODUCT_UPDATED, AGGREGATE.AUCTION, {}),
      ),
    ).toEqual([]);
  });

  it('updates auction viewers and tells the outbid leader', async () => {
    const { service } = setup();
    const pushes = await service.pushesFor(
      event(DOMAIN_EVENT.AUCTION_BID_PLACED, AGGREGATE.AUCTION, {
        productId: 'agg-1',
        sellerId: 'seller',
        currentPrice: 1_600,
        minNextBid: 1_700,
        bidsCount: 3,
        bidderId: 'bob',
        previousLeaderId: 'alice',
        bidId: 'bid-1',
        status: 'ACTIVE',
        leadingBidderId: 'bob',
        winnerId: null,
      }),
    );
    expect(pushes.map((p) => [p.rooms, p.event])).toEqual([
      [['auction:agg-1', 'seller:seller'], WS_SERVER_EVENT.AUCTION_UPDATED],
      [['user:alice'], WS_SERVER_EVENT.NOTIFICATION],
    ]);
    expect(pushes[0].ownerId).toBe('bob');
    for (const field of [
      'previousLeaderId',
      'leadingBidderId',
      'winnerId',
      'bidderId',
    ]) {
      expect(pushes[0].message.data).not.toHaveProperty(field);
    }
    expect(pushes[1].ownerId).toBeUndefined();
    expect(pushes[1].message.data).toEqual({
      kind: NOTIFICATION_KIND.AUCTION_OUTBID,
      productId: 'agg-1',
      currentPrice: 1_600,
      minNextBid: 1_700,
    });
  });

  it('does not notify a bidder who outbids themselves', async () => {
    const { service } = setup();
    const pushes = await service.pushesFor(
      event(DOMAIN_EVENT.AUCTION_BID_PLACED, AGGREGATE.AUCTION, {
        bidderId: 'bob',
        previousLeaderId: 'bob',
      }),
    );
    expect(pushes).toHaveLength(1);
  });

  it('notifies the winner and the expired winner', async () => {
    const { service } = setup();
    const won = await service.pushesFor(
      event(DOMAIN_EVENT.AUCTION_WON, AGGREGATE.AUCTION, {
        winnerId: 'bob',
        amount: 2_000,
        checkoutDeadline: '2026-06-02T12:00:00.000Z',
      }),
    );
    expect(won[0].ownerId).toBe('bob');
    expect(won[0].message.data).not.toHaveProperty('winnerId');
    expect(won[1]).toMatchObject({
      rooms: ['user:bob'],
      message: {
        data: { kind: NOTIFICATION_KIND.AUCTION_WON, amount: 2_000 },
      },
    });
    const expired = await service.pushesFor(
      event(DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED, AGGREGATE.AUCTION, {
        previousWinnerId: 'bob',
        relisted: true,
      }),
    );
    expect(expired[1].rooms).toEqual(['user:bob']);
  });

  it('routes seller order events to the seller and the customer', async () => {
    const { service } = setup();
    const created = await service.pushesFor(
      event(DOMAIN_EVENT.SELLER_ORDER_CREATED, AGGREGATE.SELLER_ORDER, {
        sellerOrderId: 'so-1',
        orderId: 'o-1',
        sellerId: 'seller',
        customerId: 'buyer',
        status: 'NEW',
        orderStatus: 'NEW',
        subtotal: 1_000,
        commissionAmount: 100,
        items: [],
      }),
    );
    expect(created.map((p) => [p.rooms, p.event])).toEqual([
      [['seller:seller'], WS_SERVER_EVENT.SELLER_ORDER_CREATED],
      [['user:buyer'], WS_SERVER_EVENT.ORDER_UPDATED],
    ]);

    const [changed] = await service.pushesFor(
      event(DOMAIN_EVENT.SELLER_ORDER_STATUS_CHANGED, AGGREGATE.SELLER_ORDER, {
        sellerOrderId: 'so-1',
        orderId: 'o-1',
        sellerId: 'seller',
        customerId: 'buyer',
        from: 'NEW',
        to: 'SHIPPED',
        orderStatus: 'SHIPPED',
      }),
    );
    expect(changed.rooms).toEqual(['user:buyer', 'seller:seller']);
    expect(changed.message.data).toEqual({
      orderId: 'o-1',
      sellerOrderId: 'so-1',
      previousStatus: 'NEW',
      sellerOrderStatus: 'SHIPPED',
      orderStatus: 'SHIPPED',
    });
  });

  it('looks up the customer of a failed payment', async () => {
    const { service, findUnique } = setup('buyer');
    const pushes = await service.pushesFor(
      event(DOMAIN_EVENT.PAYMENT_FAILED, AGGREGATE.PAYMENT, {
        paymentId: 'p-1',
        orderId: 'o-1',
        reason: 'DECLINED',
      }),
    );
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'o-1' } }),
    );
    expect(pushes.map((p) => p.rooms)).toEqual([
      ['user:buyer'],
      ['user:buyer'],
    ]);
    expect(pushes[0].message.data).toEqual({
      orderId: 'o-1',
      orderStatus: 'PAYMENT_FAILED',
    });
  });

  it('tells the buyer that the cart was refilled after a failed payment', async () => {
    const { service } = setup();
    const [push] = await service.pushesFor(
      event(DOMAIN_EVENT.CART_RESTORED, AGGREGATE.CART, {
        cartId: 'cart-1',
        userId: 'buyer',
        orderId: 'o-1',
        productIds: ['p1'],
      }),
    );
    expect(push).toMatchObject({
      rooms: ['user:buyer'],
      event: WS_SERVER_EVENT.CART_UPDATED,
      message: {
        type: DOMAIN_EVENT.CART_RESTORED,
        data: { cartId: 'cart-1', orderId: 'o-1', productIds: ['p1'] },
      },
    });
  });

  it('skips a failed payment whose order is gone', async () => {
    const { service } = setup(null);
    expect(
      await service.pushesFor(
        event(DOMAIN_EVENT.PAYMENT_FAILED, AGGREGATE.PAYMENT, {
          orderId: 'o-1',
        }),
      ),
    ).toEqual([]);
  });

  it('notifies sellers about moderation decisions', async () => {
    const { service } = setup();
    const [rejected] = await service.pushesFor(
      event(DOMAIN_EVENT.SELLER_REJECTED, AGGREGATE.SELLER, {
        sellerId: 'seller',
        reason: 'No documents',
      }),
    );
    expect(rejected).toMatchObject({
      rooms: ['user:seller'],
      message: {
        data: {
          kind: NOTIFICATION_KIND.SELLER_REJECTED,
          reason: 'No documents',
        },
      },
    });
  });

  it('notifies both parties when a dispute is resolved', async () => {
    const { service } = setup();
    const pushes = await service.pushesFor(
      event(DOMAIN_EVENT.DISPUTE_RESOLVED, AGGREGATE.DISPUTE, {
        disputeId: 'd-1',
        orderId: 'o-1',
        sellerOrderId: 'so-1',
        sellerId: 'seller',
        customerId: 'buyer',
        resolution: 'FULL_REFUND',
        refundAmount: 1_000,
      }),
    );
    expect(pushes.map((p) => p.rooms)).toEqual([
      ['user:buyer'],
      ['user:seller'],
    ]);
    expect(pushes[0].message.data).toMatchObject({
      kind: NOTIFICATION_KIND.DISPUTE_RESOLVED,
      refundAmount: 1_000,
      audience: NOTIFICATION_AUDIENCE.CUSTOMER,
    });
    expect(pushes[1].message.data).toMatchObject({
      audience: NOTIFICATION_AUDIENCE.SELLER,
    });
  });

  it('tells an approved seller to refresh the session for the new role', async () => {
    const { service } = setup();
    const [push] = await service.pushesFor(
      event(DOMAIN_EVENT.SELLER_APPROVED, AGGREGATE.SELLER, {
        sellerId: 'seller',
      }),
    );
    expect(push.rooms).toEqual(['user:seller']);
    expect(push.message.data).toEqual({
      kind: NOTIFICATION_KIND.SELLER_APPROVED,
      rolesChanged: true,
    });
  });
});
