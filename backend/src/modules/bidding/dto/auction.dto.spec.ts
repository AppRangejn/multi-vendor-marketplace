import type { Auction } from '#generated/prisma/client.js';
import type { BidWithBidder } from '../repositories/bids.repository.js';
import { AuctionDto, BidDto } from './auction.dto.js';

const auction = (overrides: Partial<Auction> = {}) =>
  ({
    productId: 'lot-1',
    status: 'ACTIVE',
    round: 1,
    startPrice: 1_000,
    bidStep: 100,
    currentPrice: 1_500,
    bidsCount: 2,
    leadingBidderId: 'alice',
    winnerId: null,
    checkoutDeadline: null,
    startsAt: new Date('2026-12-10T10:00:00Z'),
    endsAt: new Date('2026-12-10T12:00:00Z'),
    version: 3,
    ...overrides,
  }) as Auction;

const product = { title: 'Lamp', sellerId: 'seller' };

describe('AuctionDto', () => {
  it('exposes isMine instead of the leader and winner ids', () => {
    const dto = AuctionDto.from(auction(), product, 'alice');
    expect(dto.isMine).toBe(true);
    expect(dto).not.toHaveProperty('leadingBidderId');
    expect(dto).not.toHaveProperty('winnerId');
    expect(AuctionDto.from(auction(), product, 'bob').isMine).toBe(false);
    expect(AuctionDto.from(auction(), product).isMine).toBe(false);
  });

  it('marks a finished auction as mine for the winner only', () => {
    const won = auction({
      status: 'AWAITING_CHECKOUT',
      winnerId: 'alice',
    });
    expect(AuctionDto.from(won, product, 'alice').isMine).toBe(true);
    const cancelled = auction({ status: 'UNSOLD', winnerId: null });
    expect(AuctionDto.from(cancelled, product, 'alice').isMine).toBe(false);
  });
});

describe('BidDto', () => {
  const bid = {
    id: 'bid-1',
    amount: 1_500,
    round: 1,
    createdAt: new Date(),
    bidder: { id: 'alice', name: 'alice' },
  } as unknown as BidWithBidder;

  it('masks the bidder and flags only the viewer’s own bids', () => {
    expect(BidDto.from(bid, 'alice').bidder).toEqual({
      displayName: 'A***',
      isMine: true,
    });
    expect(BidDto.from(bid, 'bob').bidder.isMine).toBe(false);
    expect(BidDto.from(bid).bidder).not.toHaveProperty('id');
  });
});
