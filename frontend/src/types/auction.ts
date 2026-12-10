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
  isMine: boolean;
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
  bidder: { displayName: string; isMine: boolean };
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
    | 'endsAt'
    | 'isMine'
    | 'checkoutDeadline'
  >
>;
