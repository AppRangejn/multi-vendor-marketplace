import { AUCTION_RULES, ERROR_CODE } from '#common/constants/index.js';
import type { Auction } from '#generated/prisma/client.js';
import {
  assertAuctionNotEnded,
  assertAuctionSchedule,
  assertAuctionUnlocked,
  assertTransition,
} from './product-rules.js';

const now = new Date('2026-12-08T12:00:00Z');
const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
const HOUR = 3_600_000;

const auction = (overrides: Partial<Auction> = {}) =>
  ({
    status: 'SCHEDULED',
    bidsCount: 0,
    endsAt: at(HOUR),
    ...overrides,
  }) as Auction;

describe('product rules', () => {
  it('rejects transitions outside the state machine', () => {
    expect(() => assertTransition('DRAFT', 'ACTIVE')).toThrow(
      expect.objectContaining({ code: ERROR_CODE.INVALID_STATUS_TRANSITION }),
    );
    expect(() =>
      assertTransition('PENDING_MODERATION', 'ACTIVE'),
    ).not.toThrow();
  });

  it.each([
    [
      'starts in the past',
      at(-2 * AUCTION_RULES.START_CLOCK_SKEW_MS),
      at(HOUR),
    ],
    ['is too short', at(0), at(AUCTION_RULES.MIN_DURATION_MS - 1)],
    ['is too long', at(0), at(AUCTION_RULES.MAX_DURATION_MS + 1)],
    ['ends before it starts', at(HOUR), at(0)],
  ])('rejects a schedule that %s', (_, startsAt, endsAt) => {
    expect(() => assertAuctionSchedule({ startsAt, endsAt }, now)).toThrow(
      expect.objectContaining({ code: ERROR_CODE.INVALID_AUCTION_SCHEDULE }),
    );
  });

  it('accepts a schedule that starts within the clock skew', () => {
    expect(() =>
      assertAuctionSchedule({ startsAt: at(-1000), endsAt: at(HOUR) }, now),
    ).not.toThrow();
  });

  it('refuses to publish an auction that already ended', () => {
    expect(() => assertAuctionNotEnded(auction({ endsAt: now }), now)).toThrow(
      expect.objectContaining({ code: ERROR_CODE.INVALID_AUCTION_SCHEDULE }),
    );
    expect(() => assertAuctionNotEnded(null, now)).not.toThrow();
  });

  it.each(['ACTIVE', 'AWAITING_CHECKOUT', 'SOLD'] as const)(
    'locks a %s auction against withdrawal',
    (status) => {
      expect(() => assertAuctionUnlocked(auction({ status }))).toThrow(
        expect.objectContaining({ code: ERROR_CODE.AUCTION_LOCKED }),
      );
    },
  );

  it.each(['SCHEDULED', 'UNSOLD', 'CHECKOUT_EXPIRED'] as const)(
    'allows withdrawing a %s auction',
    (status) => {
      expect(() => assertAuctionUnlocked(auction({ status }))).not.toThrow();
    },
  );
});
