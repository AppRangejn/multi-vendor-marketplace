import { ERROR_CODE } from '#common/constants/index.js';
import { assertBidAccepted, minNextBid } from './bid-rules.js';

const now = new Date('2026-06-01T12:00:00Z');
const auction = (overrides: Record<string, unknown> = {}) => ({
  status: 'ACTIVE' as const,
  startsAt: new Date('2026-06-01T10:00:00Z'),
  endsAt: new Date('2026-06-01T13:00:00Z'),
  startPrice: 1_000,
  bidStep: 100,
  currentPrice: 1_000,
  bidsCount: 0,
  product: { sellerId: 'seller', status: 'ACTIVE' as const, deletedAt: null },
  ...overrides,
});

const codeOf = (fn: () => void) => {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as { code: string }).code;
  }
};

describe('minNextBid', () => {
  it('is the start price before the first bid and current + step after', () => {
    expect(minNextBid(auction())).toBe(1_000);
    expect(minNextBid(auction({ bidsCount: 1, currentPrice: 1_500 }))).toBe(
      1_600,
    );
  });
});

describe('assertBidAccepted', () => {
  it('accepts the start price as the opening bid', () => {
    expect(
      codeOf(() => assertBidAccepted(auction(), 'buyer', 1_000, now)),
    ).toBe(null);
  });

  it.each([
    ['below the opening price', auction(), 999, ERROR_CODE.BID_TOO_LOW],
    [
      'below current + step',
      auction({ bidsCount: 3, currentPrice: 2_000 }),
      2_099,
      ERROR_CODE.BID_TOO_LOW,
    ],
    [
      'on a scheduled auction',
      auction({ status: 'SCHEDULED' }),
      5_000,
      ERROR_CODE.AUCTION_NOT_ACTIVE,
    ],
    [
      'before the start',
      auction({ startsAt: new Date('2026-06-01T12:00:01Z') }),
      5_000,
      ERROR_CODE.AUCTION_NOT_ACTIVE,
    ],
    [
      'exactly at the deadline',
      auction({ endsAt: now }),
      5_000,
      ERROR_CODE.AUCTION_ENDED,
    ],
    [
      'after it closed',
      auction({ status: 'AWAITING_CHECKOUT' }),
      5_000,
      ERROR_CODE.AUCTION_ENDED,
    ],
    [
      'on an unpublished product',
      auction({
        product: {
          sellerId: 'seller',
          status: 'PENDING_MODERATION',
          deletedAt: null,
        },
      }),
      5_000,
      ERROR_CODE.AUCTION_NOT_ACTIVE,
    ],
  ])('rejects a bid %s', (_name, lot, amount, code) => {
    expect(codeOf(() => assertBidAccepted(lot, 'buyer', amount, now))).toBe(
      code,
    );
  });

  it('rejects bids from the seller', () => {
    expect(
      codeOf(() => assertBidAccepted(auction(), 'seller', 5_000, now)),
    ).toBe(ERROR_CODE.CANNOT_BID_OWN_AUCTION);
  });
});
