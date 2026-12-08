import { ERROR_CODE } from '#common/constants/index.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { AuctionsRepository } from '../repositories/auctions.repository.js';
import type { BidsRepository } from '../repositories/bids.repository.js';
import { BiddingService } from './bidding.service.js';

const now = new Date('2026-06-01T12:00:00Z');
const lot = {
  productId: 'lot-1',
  status: 'ACTIVE',
  round: 2,
  startsAt: new Date('2026-06-01T10:00:00Z'),
  endsAt: new Date('2026-06-01T13:00:00Z'),
  startPrice: 1_000,
  bidStep: 100,
  currentPrice: 1_500,
  bidsCount: 2,
  leadingBidderId: 'rival',
  winnerId: null,
  checkoutDeadline: null,
  version: 5,
  product: {
    title: 'Lamp',
    sellerId: 'seller',
    status: 'ACTIVE',
    deletedAt: null,
  },
};

function setup() {
  const tx = {
    user: {
      findUniqueOrThrow: vi
        .fn()
        .mockResolvedValue({ id: 'buyer', name: 'bob' }),
    },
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
    lock: vi.fn().mockResolvedValue({ auction: lot, now }),
    update: vi.fn(
      (_id: string, data: { currentPrice: number; leadingBidderId: string }) =>
        Promise.resolve({
          ...lot,
          currentPrice: data.currentPrice,
          leadingBidderId: data.leadingBidderId,
          bidsCount: lot.bidsCount + 1,
          version: lot.version + 1,
        }),
    ),
  };
  const bids = {
    create: vi.fn((data: object) =>
      Promise.resolve({ ...data, id: 'bid-1', createdAt: now }),
    ),
  };
  const outbox = { append: vi.fn() };
  const cache = { invalidateProduct: vi.fn() };
  const metrics = { bids: { inc: vi.fn() } };
  const service = new BiddingService(
    idempotency as unknown as IdempotencyService,
    auctions as unknown as AuctionsRepository,
    bids as unknown as BidsRepository,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
    metrics as unknown as MetricsService,
  );
  return { service, auctions, bids, outbox, cache, metrics, idempotency };
}

describe('BiddingService.placeBid', () => {
  it('locks the auction, records the bid in the current round and emits bid_placed', async () => {
    const { service, auctions, bids, outbox, cache, metrics } = setup();

    const result = await service.placeBid('buyer', 'lot-1', 1_600, 'key-12345');

    expect(auctions.lock).toHaveBeenCalledWith('lot-1', expect.anything());
    expect(bids.create).toHaveBeenCalledWith(
      { auctionId: 'lot-1', bidderId: 'buyer', amount: 1_600, round: 2 },
      expect.anything(),
    );
    expect(result.auction).toMatchObject({
      currentPrice: 1_600,
      leadingBidderId: 'buyer',
      minNextBid: 1_700,
      bidsCount: 3,
    });
    expect(result.bid.bidder.displayName).toBe('B***');
    expect(outbox.append.mock.calls[0][1]).toMatchObject({
      type: 'auction.bid_placed',
      aggregateId: 'lot-1',
      payload: { amount: 1_600, previousLeaderId: 'rival' },
    });
    expect(cache.invalidateProduct).toHaveBeenCalledWith('lot-1');
    expect(metrics.bids.inc).toHaveBeenCalledWith({ result: 'accepted' });
  });

  it('counts rejected bids by error code and writes nothing', async () => {
    const { service, bids, metrics } = setup();
    await expect(
      service.placeBid('buyer', 'lot-1', 1_550, 'key-12345'),
    ).rejects.toMatchObject({ code: ERROR_CODE.BID_TOO_LOW });
    expect(bids.create).not.toHaveBeenCalled();
    expect(metrics.bids.inc).toHaveBeenCalledWith({
      result: ERROR_CODE.BID_TOO_LOW,
    });
  });

  it('returns 404 for unknown auctions', async () => {
    const { service, auctions } = setup();
    auctions.lock.mockResolvedValue(null);
    await expect(
      service.placeBid('buyer', 'nope', 1_600, 'key-12345'),
    ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
  });

  it('does not re-count or re-invalidate replayed bids', async () => {
    const { service, idempotency, metrics, cache } = setup();
    idempotency.run.mockResolvedValue({
      value: { auction: { bidsCount: 3 } },
      replayed: true,
    });
    await service.placeBid('buyer', 'lot-1', 1_600, 'key-12345');
    expect(metrics.bids.inc).not.toHaveBeenCalled();
    expect(cache.invalidateProduct).not.toHaveBeenCalled();
  });
});
