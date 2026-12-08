import type { ProductWithDetails } from '../repositories/products.repository.js';
import { PublicProductDto, SellerProductDto } from './product-response.dto.js';

const base = {
  id: 'p1',
  type: 'AUCTION',
  title: 'Watch',
  description: 'Vintage',
  price: null,
  stock: 1,
  version: 1,
  ratingAvg: '4.50',
  ratingCount: 2,
  status: 'ACTIVE',
  moderationNote: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  seller: { userId: 's1', storeName: 'Shop' },
  category: { id: 'c1', name: 'Watches', slug: 'watches' },
};

const withAuction = (bidsCount: number) =>
  ({
    ...base,
    auction: {
      startPrice: 1000,
      bidStep: 100,
      currentPrice: bidsCount ? 1500 : 1000,
      bidsCount,
      startsAt: new Date(),
      endsAt: new Date(),
      status: 'ACTIVE',
    },
  }) as unknown as ProductWithDetails;

describe('product response mapping', () => {
  it('asks for the start price before the first bid', () => {
    expect(PublicProductDto.from(withAuction(0)).auction?.minNextBid).toBe(
      1000,
    );
  });

  it('asks for current price plus step after bids', () => {
    expect(PublicProductDto.from(withAuction(3)).auction?.minNextBid).toBe(
      1600,
    );
  });

  it('exposes a numeric rating and hides moderation data publicly', () => {
    const dto = PublicProductDto.from(withAuction(0));
    expect(dto.rating).toEqual({ average: 4.5, count: 2 });
    expect(dto).not.toHaveProperty('moderationNote');
    expect(dto).not.toHaveProperty('status');
    expect(SellerProductDto.from(withAuction(0))).toMatchObject({
      status: 'ACTIVE',
      moderationNote: null,
    });
  });
});
