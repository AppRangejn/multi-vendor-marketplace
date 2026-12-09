import { AUCTION_STATUS } from '@/constants/auction';
import type { AuctionLiveData } from '@/types/auction';
import type { SellerDashboard } from '@/types/seller';

export const applyAuctionUpdate = (
  dashboard: SellerDashboard,
  update: AuctionLiveData,
): boolean => {
  const index = dashboard.activeAuctions.findIndex(
    (auction) => auction.productId === update.productId,
  );
  const active =
    (update.status ?? AUCTION_STATUS.ACTIVE) === AUCTION_STATUS.ACTIVE;
  if (index === -1) return active && update.status !== undefined;
  if (!active) {
    dashboard.activeAuctions.splice(index, 1);
    return true;
  }
  const auction = dashboard.activeAuctions[index];
  if (update.currentPrice !== undefined)
    auction.currentPrice = update.currentPrice;
  if (update.bidsCount !== undefined) auction.bidsCount = update.bidsCount;
  if (update.leadingBidderId !== undefined) {
    auction.leadingBidderId = update.leadingBidderId;
  }
  if (update.endsAt !== undefined) auction.endsAt = update.endsAt;
  return false;
};
