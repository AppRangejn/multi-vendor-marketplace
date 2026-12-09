import type { AuctionStatus } from '@/constants/auction';

export interface Auction {
  productId: string;
  title: string;
  sellerId: string;
  status: AuctionStatus;
  round: number;
  startPrice: number;
  bidStep: number;
  currentPrice: number;
  minNextBid: number;
  bidsCount: number;
  leadingBidderId: string | null;
  winnerId: string | null;
  checkoutDeadline: string | null;
  startsAt: string;
  endsAt: string;
  serverTime: string;
  version: number;
}

export interface Bid {
  id: string;
  amount: number;
  round: number;
  bidder: { id: string; displayName: string };
  createdAt: string;
}

export interface BidResult {
  bid: Bid;
  auction: Auction;
}

export type AuctionLiveData = Partial<
  Pick<
    Auction,
    | 'productId'
    | 'status'
    | 'round'
    | 'currentPrice'
    | 'minNextBid'
    | 'bidsCount'
    | 'leadingBidderId'
    | 'endsAt'
    | 'winnerId'
    | 'checkoutDeadline'
  >
>;
