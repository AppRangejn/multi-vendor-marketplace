import { AUCTION_STATUS } from '#common/constants/index.js';

interface AuctionOwnership {
  status?: unknown;
  leadingBidderId?: unknown;
  winnerId?: unknown;
}

export const auctionOwnerId = (auction: AuctionOwnership): string | null => {
  const owner =
    auction.status === AUCTION_STATUS.ACTIVE
      ? auction.leadingBidderId
      : auction.winnerId;
  return typeof owner === 'string' ? owner : null;
};

export const isAuctionMine = (
  auction: AuctionOwnership,
  viewerId: string | undefined,
): boolean => viewerId !== undefined && auctionOwnerId(auction) === viewerId;
