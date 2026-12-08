import { ERROR_CODE } from '#common/constants/index.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { OrderPlacementService } from '#modules/orders/services/order-placement.service.js';
import type {
  AuctionsRepository,
  AuctionWithProduct,
} from '../repositories/auctions.repository.js';
import type { BidsRepository } from '../repositories/bids.repository.js';
import { AuctionsService } from './auctions.service.js';

const now = new Date('2026-06-01T12:00:00Z');
const lot = (overrides: Record<string, unknown> = {}) =>
  ({
    productId: 'lot-1',
    status: 'AWAITING_CHECKOUT',
    round: 1,
    startPrice: 1_000,
    bidStep: 100,
    currentPrice: 2_500,
    bidsCount: 3,
    leadingBidderId: 'winner',
    winnerId: 'winner',
    checkoutDeadline: new Date('2026-06-02T12:00:00Z'),
    startsAt: new Date('2026-06-01T10:00:00Z'),
    endsAt: new Date('2026-06-01T11:00:00Z'),
    version: 4,
    product: {
      id: 'lot-1',
      title: 'Lamp',
      sellerId: 'seller',
      status: 'ACTIVE',
      deletedAt: null,
    },
    ...overrides,
  }) as unknown as AuctionWithProduct;

function setup(current: AuctionWithProduct | null = lot()) {
  const tx = { product: { updateMany: vi.fn() } };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const idempotency = {
    run: vi.fn(
      async (_req: unknown, work: (client: unknown) => Promise<unknown>) => ({
        value: await work(tx),
        replayed: false,
      }),
    ),
  };
  const auctions = {
    lock: vi.fn().mockResolvedValue(current && { auction: current, now }),
    hasOpenWinOrder: vi.fn().mockResolvedValue(false),
    update: vi.fn((_id: string, data: object) =>
      Promise.resolve({ ...current, ...data }),
    ),
  };
  const placement = {
    place: vi.fn().mockResolvedValue({ id: 'order-1', sellerOrders: [] }),
    placed: vi.fn(),
  };
  const outbox = { append: vi.fn() };
  const cache = { invalidateProduct: vi.fn() };
  const service = new AuctionsService(
    prisma as unknown as PrismaService,
    idempotency as unknown as IdempotencyService,
    auctions as unknown as AuctionsRepository,
    {} as BidsRepository,
    placement as unknown as OrderPlacementService,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
  );
  return { service, auctions, placement, outbox };
}

describe('AuctionsService.checkout', () => {
  it('places a single-lot order at the winning price', async () => {
    const { service, placement } = setup();
    await service.checkout('winner', 'lot-1', 'key-12345');
    expect(placement.place.mock.calls[0][2]).toEqual([
      expect.objectContaining({
        quantity: 1,
        unitPrice: 2_500,
        isAuctionWin: true,
      }),
    ]);
    expect(placement.placed).toHaveBeenCalled();
  });

  it.each([
    ['someone else', 'rival', lot(), ERROR_CODE.AUCTION_NOT_WON_BY_USER],
    [
      'a still running auction',
      'winner',
      lot({ status: 'ACTIVE' }),
      ERROR_CODE.AUCTION_NOT_WON_BY_USER,
    ],
    [
      'after the window',
      'winner',
      lot({ checkoutDeadline: new Date('2026-06-01T11:59:59Z') }),
      ERROR_CODE.AUCTION_ENDED,
    ],
  ])('refuses %s', async (_name, user, current, code) => {
    const { service, placement } = setup(current);
    await expect(
      service.checkout(user, 'lot-1', 'key-12345'),
    ).rejects.toMatchObject({ code });
    expect(placement.place).not.toHaveBeenCalled();
  });

  it('refuses a second checkout while the first order is open', async () => {
    const { service, auctions } = setup();
    auctions.hasOpenWinOrder.mockResolvedValue(true);
    await expect(
      service.checkout('winner', 'lot-1', 'key-12345'),
    ).rejects.toMatchObject({
      code: ERROR_CODE.CONFLICT,
    });
  });
});

describe('AuctionsService.relist', () => {
  it('starts a new round from the start price', async () => {
    const { service, auctions, outbox } = setup(
      lot({ status: 'UNSOLD', winnerId: null }),
    );
    const result = await service.relist('seller', 'lot-1', {
      endsAt: '2026-06-02T12:00:00Z',
    });
    expect(auctions.update.mock.calls[0][1]).toMatchObject({
      status: 'ACTIVE',
      round: { increment: 1 },
      currentPrice: 1_000,
      bidsCount: 0,
      startsAt: now,
    });
    expect(result.status).toBe('ACTIVE');
    expect(outbox.append).toHaveBeenCalled();
  });

  it('only lets the owner relist finished lots', async () => {
    await expect(
      setup(lot({ status: 'UNSOLD' })).service.relist('rival', 'lot-1', {
        endsAt: '2026-06-02T12:00:00Z',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
    await expect(
      setup(lot({ status: 'ACTIVE' })).service.relist('seller', 'lot-1', {
        endsAt: '2026-06-02T12:00:00Z',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODE.INVALID_STATUS_TRANSITION });
  });

  it('relists a sold lot once its winning order was cancelled or refunded', async () => {
    const { service, auctions } = setup(lot({ status: 'SOLD' }));
    const result = await service.relist('seller', 'lot-1', {
      endsAt: '2026-06-02T12:00:00Z',
    });
    expect(auctions.hasOpenWinOrder).toHaveBeenCalledWith(
      'lot-1',
      expect.anything(),
    );
    expect(result.status).toBe('ACTIVE');
  });

  it('keeps a sold lot locked while its winning order is still open', async () => {
    const { service, auctions } = setup(lot({ status: 'SOLD' }));
    auctions.hasOpenWinOrder.mockResolvedValue(true);
    await expect(
      service.relist('seller', 'lot-1', { endsAt: '2026-06-02T12:00:00Z' }),
    ).rejects.toMatchObject({ code: ERROR_CODE.INVALID_STATUS_TRANSITION });
  });
});
