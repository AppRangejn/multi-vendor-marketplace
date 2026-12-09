import { buildProductFilter, searchWindow } from './meilisearch.adapter.js';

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

describe('searchWindow', () => {
  it('asks for an exact page when the offset falls on a page boundary', () => {
    expect(searchWindow({ limit: 20, offset: 0 })).toEqual({
      page: 1,
      hitsPerPage: 20,
    });
    expect(searchWindow({ limit: 20, offset: 1_980 })).toEqual({
      page: 100,
      hitsPerPage: 20,
    });
  });

  it('keeps raw offset paging for unaligned offsets', () => {
    expect(searchWindow({ limit: 20, offset: 5 })).toEqual({
      limit: 20,
      offset: 5,
    });
  });
});
