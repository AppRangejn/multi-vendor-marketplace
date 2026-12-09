import { describe, expect, it } from 'vitest';
import {
  readCatalogParams,
  toCatalogQuery,
  writeCatalogParams,
} from './catalog-params';

const CATEGORY = '33333333-3333-4333-8333-333333333333';

describe('catalog params', () => {
  it('round-trips filters and page through the URL', () => {
    const state = {
      filters: {
        q: 'лампа',
        categoryId: CATEGORY,
        type: 'FIXED_PRICE' as const,
        minPrice: 1000,
        maxPrice: 50000,
        minRating: 4,
        inStock: true,
        sort: 'price_asc' as const,
      },
      page: 3,
    };
    expect(readCatalogParams(writeCatalogParams(state))).toEqual(state);
  });

  it('drops values the API would reject', () => {
    const { filters, page } = readCatalogParams(
      new URLSearchParams(
        'categoryId=nope&type=BARTER&minPrice=-1&maxPrice=1.5&minRating=9&inStock=yes&sort=random&page=0',
      ),
    );
    expect(
      Object.values(filters).filter((value) => value !== undefined),
    ).toEqual([]);
    expect(page).toBe(1);
  });

  it('builds an API query with offset paging and no empty keys', () => {
    expect(
      toCatalogQuery({ filters: { q: 'x', inStock: undefined }, page: 2 }),
    ).toEqual({
      q: 'x',
      limit: 20,
      offset: 20,
    });
  });
});
