import type { Category } from '#generated/prisma/client.js';
import { CategoryTree } from '#modules/categories/services/category-tree.js';
import type { ProductWithDetails } from '#modules/products/repositories/products.repository.js';
import { isIndexable, toSearchDocument } from './product-document.js';

const category = (id: string, parentId: string | null) =>
  ({ id, parentId, name: id, slug: id }) as Category;
const tree = new CategoryTree([
  category('root', null),
  category('leaf', 'root'),
]);

const product = (overrides: Partial<ProductWithDetails> = {}) =>
  ({
    id: 'p1',
    title: 'Camera',
    description: 'Film',
    type: 'FIXED_PRICE',
    status: 'ACTIVE',
    deletedAt: null,
    categoryId: 'leaf',
    category: { id: 'leaf', name: 'Cameras', slug: 'cameras' },
    sellerId: 's1',
    seller: { userId: 's1', storeName: 'Gadget Hub' },
    price: 2500,
    stock: 0,
    ratingAvg: '4.25',
    ratingCount: 4,
    version: 7,
    createdAt: new Date(1_000),
    auction: null,
    ...overrides,
  }) as unknown as ProductWithDetails;

describe('search document', () => {
  it('maps a product with its category path for subtree filters', () => {
    expect(toSearchDocument(product(), tree)).toEqual({
      id: 'p1',
      title: 'Camera',
      description: 'Film',
      type: 'FIXED_PRICE',
      categoryId: 'leaf',
      categoryName: 'Cameras',
      categoryPath: ['root', 'leaf'],
      sellerId: 's1',
      sellerName: 'Gadget Hub',
      price: 2500,
      rating: 4.25,
      ratingCount: 4,
      inStock: false,
      createdAt: 1_000,
      version: 7,
    });
  });

  it('indexes auctions by their current price', () => {
    const lot = product({
      type: 'AUCTION',
      price: null,
      auction: { currentPrice: 9_900 } as ProductWithDetails['auction'],
    });
    expect(toSearchDocument(lot, tree).price).toBe(9_900);
  });

  it.each([
    ['active', {}, true],
    ['in moderation', { status: 'PENDING_MODERATION' }, false],
    ['deleted', { deletedAt: new Date() }, false],
  ] as const)(
    'treats an %s product as indexable=%s',
    (_, overrides, expected) => {
      expect(
        isIndexable(product(overrides as Partial<ProductWithDetails>)),
      ).toBe(expected);
    },
  );
});
