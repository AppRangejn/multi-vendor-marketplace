import { buildProductFilter } from './meilisearch.adapter.js';

describe('buildProductFilter', () => {
  it('combines every filter with AND and categories with OR', () => {
    expect(
      buildProductFilter({
        categoryIds: ['c1', 'c2'],
        sellerId: 's1',
        type: 'AUCTION',
        minPrice: 100,
        maxPrice: 500,
        minRating: 4,
        inStock: true,
        sort: 'relevance',
        limit: 20,
        offset: 0,
      }),
    ).toEqual([
      'categoryPath = "c1" OR categoryPath = "c2"',
      'sellerId = "s1"',
      'type = "AUCTION"',
      'price >= 100',
      'price <= 500',
      'rating >= 4',
      'inStock = true',
    ]);
  });

  it('keeps zero and false filters', () => {
    expect(
      buildProductFilter({
        minPrice: 0,
        inStock: false,
        sort: 'newest',
        limit: 1,
        offset: 0,
      }),
    ).toEqual(['price >= 0', 'inStock = false']);
  });

  it('escapes quotes in filter values', () => {
    expect(
      buildProductFilter({
        sellerId: 'a"b',
        sort: 'newest',
        limit: 1,
        offset: 0,
      }),
    ).toEqual(['sellerId = "a\\"b"']);
  });
});
