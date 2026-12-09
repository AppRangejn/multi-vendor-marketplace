import {
  AUCTION_LOT_STOCK,
  AUCTION_UNSOLD_REASON,
  DOMAIN_EVENT,
} from '#common/constants/index.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { ProductEvents } from '#modules/products/services/product-events.js';
import type {
  AuctionsRepository,
  AuctionWithProduct,
} from '../repositories/auctions.repository.js';
import { AuctionSchedulerService } from './auction-scheduler.service.js';

const now = new Date('2026-06-01T12:00:00Z');
const lot = (overrides: Partial<AuctionWithProduct> = {}) =>
  ({
    productId: 'lot-1',
    status: 'ACTIVE',
    round: 1,
    startPrice: 1_000,
    bidStep: 100,
    currentPrice: 2_500,
    bidsCount: 4,
    leadingBidderId: 'winner',
    winnerId: null,
    checkoutDeadline: null,
    startsAt: new Date('2026-06-01T10:00:00Z'),
    endsAt: new Date('2026-06-01T11:00:00Z'),
    version: 3,
    product: {
      sellerId: 'seller',
      status: 'ACTIVE',
      deletedAt: null,
      stock: 1,
    },
    ...overrides,
  }) as AuctionWithProduct;

function setup(due: AuctionWithProduct[]) {
  const tx = {
    product: {
      updateManyAndReturn: vi
        .fn()
        .mockResolvedValue([{ id: 'lot-1', stock: 1 }]),
    },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const auctions = {
    lockDue: vi.fn().mockResolvedValue(due),
    lock: vi.fn().mockResolvedValue({ auction: due[0], now }),
    update: vi.fn((_id: string, data: object) =>
      Promise.resolve({ ...due[0], ...data }),
    ),
    hasOpenWinOrder: vi.fn().mockResolvedValue(false),
    databaseNow: vi.fn().mockResolvedValue(now),
  };
  const outbox = { append: vi.fn() };
  const productEvents = { stockChanged: vi.fn() };
  const cache = { invalidateProducts: vi.fn(), invalidateProduct: vi.fn() };
  const service = new AuctionSchedulerService(
    prisma as unknown as PrismaService,
    auctions as unknown as AuctionsRepository,
    outbox as unknown as OutboxWriter,
    productEvents as unknown as ProductEvents,
    cache as unknown as CacheService,
  );
  return { service, auctions, outbox, productEvents, cache, tx };
}

const eventType = (outbox: { append: ReturnType<typeof vi.fn> }, i = 0) =>
  outbox.append.mock.calls[i][1] as {
    type: string;
    payload: Record<string, unknown>;
  };

describe('AuctionSchedulerService', () => {
  it('gives the leader a checkout window when the auction closes', async () => {
    const { service, auctions, outbox, cache } = setup([lot()]);

    expect(await service.closeDue(now)).toEqual(['lot-1']);
    expect(auctions.update.mock.calls[0][1]).toEqual({
      status: 'AWAITING_CHECKOUT',
      winnerId: 'winner',
      checkoutDeadline: new Date('2026-06-02T12:00:00Z'),
    });
    expect(eventType(outbox)).toMatchObject({
      type: 'auction.won',
      payload: { winnerId: 'winner', amount: 2_500 },
    });
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['lot-1']);
  });

  it('uses the database clock when no time is given', async () => {
    const { service, auctions } = setup([lot()]);
    await service.closeDue();
    expect(auctions.databaseNow).toHaveBeenCalled();
    expect(auctions.lockDue.mock.calls[0][2]).toBe(now);
  });

  it('marks auctions without bids as unsold', async () => {
    const { service, auctions, outbox } = setup([
      lot({ leadingBidderId: null, bidsCount: 0 }),
    ]);
    await service.closeDue(now);
    expect(auctions.update.mock.calls[0][1]).toEqual({ status: 'UNSOLD' });
    expect(eventType(outbox).type).toBe('auction.unsold');
  });

  it('puts the lot back on sale in a new round when the winner misses the window', async () => {
    const { service, auctions, outbox } = setup([
      lot({ status: 'AWAITING_CHECKOUT', winnerId: 'winner' }),
    ]);

    expect(await service.expireCheckouts(now)).toEqual(['lot-1']);
    expect(auctions.update.mock.calls[0][1]).toMatchObject({
      status: 'ACTIVE',
      round: { increment: 1 },
      currentPrice: 1_000,
      bidsCount: 0,
      leadingBidderId: null,
      winnerId: null,
      startsAt: now,
      endsAt: new Date('2026-06-01T13:00:00Z'),
    });
    expect(eventType(outbox)).toMatchObject({
      type: 'auction.checkout_expired',
      payload: { previousWinnerId: 'winner', relisted: true },
    });
  });

  it('expires without relisting when the product was withdrawn', async () => {
    const { service, auctions } = setup([
      lot({
        status: 'AWAITING_CHECKOUT',
        product: {
          sellerId: 'seller',
          status: 'ARCHIVED',
          deletedAt: new Date(),
        },
      } as Partial<AuctionWithProduct>),
    ]);
    await service.expireCheckouts(now);
    expect(auctions.update.mock.calls[0][1]).toEqual({
      status: 'CHECKOUT_EXPIRED',
    });
  });

  it('keeps the window while the winner order is being paid', async () => {
    const { service, auctions } = setup([lot({ status: 'AWAITING_CHECKOUT' })]);
    auctions.hasOpenWinOrder.mockResolvedValue(true);
    expect(await service.expireCheckouts(now)).toEqual([]);
    expect(auctions.update).not.toHaveBeenCalled();
  });

  it('marks a paid lot as sold and zeroes its stock', async () => {
    const { service, auctions, productEvents, tx } = setup([
      lot({ status: 'AWAITING_CHECKOUT' }),
    ]);
    auctions.hasOpenWinOrder.mockResolvedValue(true);
    await service.markSold(tx as never, 'lot-1');
    expect(auctions.update).toHaveBeenCalledWith(
      'lot-1',
      { status: 'SOLD' },
      tx,
    );
    expect(productEvents.stockChanged).toHaveBeenCalled();
  });

  it('ignores sold notifications for lots that are not awaiting checkout', async () => {
    const { service, auctions } = setup([lot({ status: 'SOLD' })]);
    await service.markSold({} as never, 'lot-1');
    expect(auctions.update).not.toHaveBeenCalled();
  });

  it('does not book a sale whose winning order was already closed', async () => {
    const { service, auctions, productEvents, tx } = setup([
      lot({ status: 'AWAITING_CHECKOUT' }),
    ]);
    await service.markSold(tx as never, 'lot-1');
    expect(auctions.update).not.toHaveBeenCalled();
    expect(tx.product.updateManyAndReturn).not.toHaveBeenCalled();
    expect(productEvents.stockChanged).not.toHaveBeenCalled();
  });

  it.each(['SOLD', 'AWAITING_CHECKOUT'])(
    'returns a %s lot to the seller when the sale is cancelled',
    async (status) => {
      const { service, auctions, outbox, productEvents, tx } = setup([
        lot({
          status: status as AuctionWithProduct['status'],
          winnerId: 'winner',
          checkoutDeadline: now,
          product: {
            sellerId: 'seller',
            status: 'ACTIVE',
            deletedAt: null,
            stock: 0,
          } as AuctionWithProduct['product'],
        }),
      ]);

      await service.returnLot(tx as never, 'lot-1');

      expect(auctions.update).toHaveBeenCalledWith(
        'lot-1',
        { status: 'UNSOLD', winnerId: null, checkoutDeadline: null },
        tx,
      );
      expect(tx.product.updateManyAndReturn).toHaveBeenCalledWith({
        where: { id: 'lot-1', stock: { lt: AUCTION_LOT_STOCK } },
        data: { stock: AUCTION_LOT_STOCK, version: { increment: 1 } },
      });
      expect(productEvents.stockChanged).toHaveBeenCalledWith(tx, [
        { product: { id: 'lot-1', stock: 1 }, previousStock: 0 },
      ]);
      expect(eventType(outbox)).toMatchObject({
        type: DOMAIN_EVENT.AUCTION_UNSOLD,
        payload: {
          status: 'UNSOLD',
          reason: AUCTION_UNSOLD_REASON.SALE_CANCELLED,
          previousWinnerId: 'winner',
        },
      });
    },
  );

  it('keeps a lot whose winner still has an open order', async () => {
    const { service, auctions } = setup([lot({ status: 'SOLD' })]);
    auctions.hasOpenWinOrder.mockResolvedValue(true);
    await service.returnLot({} as never, 'lot-1');
    expect(auctions.update).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'UNSOLD', 'CHECKOUT_EXPIRED'])(
    'leaves a %s lot alone',
    async (status) => {
      const { service, auctions } = setup([
        lot({ status: status as AuctionWithProduct['status'] }),
      ]);
      await service.returnLot({} as never, 'lot-1');
      expect(auctions.update).not.toHaveBeenCalled();
    },
  );
});
