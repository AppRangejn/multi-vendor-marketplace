import type { CartItemWithProduct } from '../repositories/cart.repository.js';
import { buildCartView } from './cart-view.js';

const item = (
  productId: string,
  sellerId: string,
  quantity: number,
  product: Partial<CartItemWithProduct['product']> = {},
): CartItemWithProduct =>
  ({
    id: `i-${productId}`,
    cartId: 'cart',
    productId,
    quantity,
    addedAt: new Date(0),
    product: {
      id: productId,
      sellerId,
      type: 'FIXED_PRICE',
      status: 'ACTIVE',
      title: productId,
      price: 1_000,
      stock: 10,
      deletedAt: null,
      seller: { userId: sellerId, storeName: `store-${sellerId}` },
      ...product,
    },
  }) as CartItemWithProduct;

describe('buildCartView', () => {
  it('groups lines by seller with subtotals', () => {
    const view = buildCartView(
      [
        item('a', 's1', 2),
        item('b', 's2', 1, { price: 500 }),
        item('c', 's1', 3, { price: 200 }),
      ],
      'buyer',
    );
    expect(view.sellers.map((g) => [g.sellerId, g.subtotal])).toEqual([
      ['s1', 2_600],
      ['s2', 500],
    ]);
    expect(view.total).toBe(3_100);
    expect(view.itemsCount).toBe(3);
    expect(view.checkoutReady).toBe(true);
  });

  it('flags problem lines and leaves them out of the totals', () => {
    const view = buildCartView(
      [
        item('ok', 's1', 1),
        item('gone', 's1', 1, { deletedAt: new Date(), status: 'ARCHIVED' }),
        item('short', 's2', 5, { stock: 2 }),
        item('mine', 'buyer', 1),
      ],
      'buyer',
    );
    const problems = Object.fromEntries(
      view.sellers.flatMap((g) => g.items.map((i) => [i.productId, i.problem])),
    );
    expect(problems).toEqual({
      ok: null,
      gone: 'UNAVAILABLE',
      short: 'INSUFFICIENT_STOCK',
      mine: 'OWN_PRODUCT',
    });
    expect(view.total).toBe(1_000);
    expect(view.checkoutReady).toBe(false);
  });

  it('is not ready to check out when empty', () => {
    expect(buildCartView([], 'buyer')).toMatchObject({
      sellers: [],
      total: 0,
      checkoutReady: false,
    });
  });
});
