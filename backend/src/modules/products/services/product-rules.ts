import {
  AUCTION_LOCKED_STATUSES,
  AUCTION_RULES,
  ERROR_CODE,
  PRODUCT_TRANSITIONS,
  type ProductStatus,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
} from '#common/exceptions/app.exception.js';
import type { Auction } from '#generated/prisma/client.js';

export interface AuctionSchedule {
  startsAt: Date;
  endsAt: Date;
}

export function assertTransition(from: ProductStatus, to: ProductStatus): void {
  if (!PRODUCT_TRANSITIONS[from].includes(to)) {
    throw new ConflictStateException(
      ERROR_CODE.INVALID_STATUS_TRANSITION,
      `Product cannot move from ${from} to ${to}`,
      { from, to },
    );
  }
}

export function assertAuctionSchedule(
  schedule: AuctionSchedule,
  now = new Date(),
): void {
  const duration = schedule.endsAt.getTime() - schedule.startsAt.getTime();
  const problems: string[] = [];
  if (
    schedule.startsAt.getTime() <
    now.getTime() - AUCTION_RULES.START_CLOCK_SKEW_MS
  ) {
    problems.push('startsAt must not be in the past');
  }
  if (duration < AUCTION_RULES.MIN_DURATION_MS) {
    problems.push(
      `auction must last at least ${AUCTION_RULES.MIN_DURATION_MS / 1000}s`,
    );
  }
  if (duration > AUCTION_RULES.MAX_DURATION_MS) {
    problems.push(
      `auction must last at most ${AUCTION_RULES.MAX_DURATION_MS / 86_400_000} days`,
    );
  }
  if (problems.length > 0) {
    throw new BusinessRuleException(
      ERROR_CODE.INVALID_AUCTION_SCHEDULE,
      problems.join('; '),
      { startsAt: schedule.startsAt, endsAt: schedule.endsAt },
    );
  }
}

export function assertAuctionNotEnded(
  auction: Auction | null,
  now = new Date(),
): void {
  if (auction && auction.endsAt.getTime() <= now.getTime()) {
    throw new BusinessRuleException(
      ERROR_CODE.INVALID_AUCTION_SCHEDULE,
      'Auction end time has already passed, update the schedule first',
      { endsAt: auction.endsAt },
    );
  }
}

export function assertAuctionUnlocked(auction: Auction | null): void {
  if (auction && AUCTION_LOCKED_STATUSES.includes(auction.status)) {
    throw new ConflictStateException(
      ERROR_CODE.AUCTION_LOCKED,
      `Auction is ${auction.status} and can no longer be withdrawn`,
      { auctionStatus: auction.status, bidsCount: auction.bidsCount },
    );
  }
}
