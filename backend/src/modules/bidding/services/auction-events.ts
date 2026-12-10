import { AGGREGATE, type DomainEventType } from '#common/constants/index.js';
import type { NewDomainEvent } from '#common/types/domain-event.interface.js';
import type { Auction } from '#generated/prisma/client.js';
import { minNextBid } from './bid-rules.js';

export const auctionEvent = (
  type: DomainEventType,
  auction: Auction,
  sellerId: string,
  extra: Record<string, unknown> = {},
): NewDomainEvent => ({
  type,
  aggregateType: AGGREGATE.AUCTION,
  aggregateId: auction.productId,
  aggregateVersion: auction.version,
  payload: {
    productId: auction.productId,
    sellerId,
    status: auction.status,
    round: auction.round,
    currentPrice: auction.currentPrice,
    minNextBid: minNextBid(auction),
    bidsCount: auction.bidsCount,
    leadingBidderId: auction.leadingBidderId,
    winnerId: auction.winnerId,
    endsAt: auction.endsAt.toISOString(),
    ...extra,
  },
});
