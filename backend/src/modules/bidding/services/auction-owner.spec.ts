import { auctionOwnerId, isAuctionMine } from './auction-owner.js';

describe('auction ownership', () => {
  it('is the leader while the auction is active', () => {
    const auction = {
      status: 'ACTIVE',
      leadingBidderId: 'alice',
      winnerId: null,
    };
    expect(auctionOwnerId(auction)).toBe('alice');
    expect(isAuctionMine(auction, 'alice')).toBe(true);
    expect(isAuctionMine(auction, 'bob')).toBe(false);
  });

  it('is the winner once the auction has finished', () => {
    const won = {
      status: 'AWAITING_CHECKOUT',
      leadingBidderId: 'alice',
      winnerId: 'alice',
    };
    expect(isAuctionMine(won, 'alice')).toBe(true);
    const cancelled = {
      status: 'UNSOLD',
      leadingBidderId: 'alice',
      winnerId: null,
    };
    expect(auctionOwnerId(cancelled)).toBeNull();
    expect(isAuctionMine(cancelled, 'alice')).toBe(false);
  });

  it('is never mine for an anonymous viewer', () => {
    expect(
      isAuctionMine({ status: 'ACTIVE', leadingBidderId: null }, undefined),
    ).toBe(false);
    expect(
      isAuctionMine({ status: 'ACTIVE', leadingBidderId: 'a' }, undefined),
    ).toBe(false);
  });
});
