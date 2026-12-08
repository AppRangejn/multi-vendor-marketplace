import {
  AUCTION_STATUS,
  ERROR_CODE,
  PRODUCT_STATUS,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
} from '#common/exceptions/app.exception.js';
import type { Auction, Product } from '#generated/prisma/client.js';

type BiddableAuction = Pick<
  Auction,
  | 'status'
  | 'startsAt'
  | 'endsAt'
  | 'startPrice'
  | 'bidStep'
  | 'currentPrice'
  | 'bidsCount'
> & { product: Pick<Product, 'sellerId' | 'status' | 'deletedAt'> };

export const minNextBid = (
  auction: Pick<
    Auction,
    'bidsCount' | 'currentPrice' | 'bidStep' | 'startPrice'
  >,
): number =>
  auction.bidsCount > 0
    ? auction.currentPrice + auction.bidStep
    : auction.startPrice;

export function assertBidAccepted(
  auction: BiddableAuction,
  bidderId: string,
  amount: number,
  now: Date,
): void {
  const { product } = auction;
  const live =
    product.status === PRODUCT_STATUS.ACTIVE && product.deletedAt === null;
  if (!live || auction.status === AUCTION_STATUS.SCHEDULED) {
    throw new ConflictStateException(
      ERROR_CODE.AUCTION_NOT_ACTIVE,
      'Auction is not open for bidding',
    );
  }
  if (now.getTime() < auction.startsAt.getTime()) {
    throw new ConflictStateException(
      ERROR_CODE.AUCTION_NOT_ACTIVE,
      'Auction has not started yet',
      { startsAt: auction.startsAt },
    );
  }
  if (
    auction.status !== AUCTION_STATUS.ACTIVE ||
    now.getTime() >= auction.endsAt.getTime()
  ) {
    throw new ConflictStateException(
      ERROR_CODE.AUCTION_ENDED,
      'Auction has ended',
      { endsAt: auction.endsAt },
    );
  }
  if (product.sellerId === bidderId) {
    throw new BusinessRuleException(
      ERROR_CODE.CANNOT_BID_OWN_AUCTION,
      'You cannot bid on your own auction',
    );
  }
  const minimum = minNextBid(auction);
  if (amount < minimum) {
    throw new BusinessRuleException(
      ERROR_CODE.BID_TOO_LOW,
      `Bid must be at least ${minimum}`,
      { minNextBid: minimum, currentPrice: auction.currentPrice },
    );
  }
}
