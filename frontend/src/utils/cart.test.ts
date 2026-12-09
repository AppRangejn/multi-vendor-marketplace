import { describe, expect, it } from 'vitest';
import { cart } from '@/test/fixtures';
import { findLine, removeLine, setLineQuantity } from './cart';

const LAMP = '11111111-1111-4111-8111-111111111111';
const CHAIR = '66666666-6666-4666-8666-666666666666';

describe('cart utils', () => {
  it('recalculates totals per seller', () => {
    const value = cart();
    expect(value.sellers.map((group) => group.subtotal)).toEqual([5000, 4000]);
    expect(value.total).toBe(9000);
    expect(value.itemsCount).toBe(3);
    expect(value.checkoutReady).toBe(true);
  });

  it('changes quantity and clears a stock problem once it fits', () => {
    const value = cart();
    findLine(value, LAMP)!.problem = 'INSUFFICIENT_STOCK';
    setLineQuantity(value, LAMP, 5);
    expect(findLine(value, LAMP)).toMatchObject({
      quantity: 5,
      lineTotal: 12500,
      problem: null,
    });
    expect(value.total).toBe(16500);
  });

  it('adds a line into a new seller group', () => {
    const value = cart();
    setLineQuantity(value, 'p-new', 2, {
      productId: 'p-new',
      title: 'Килим',
      unitPrice: 1000,
      availableStock: 9,
      sellerId: 'seller-c',
      storeName: 'Текстиль',
    });
    expect(value.sellers).toHaveLength(3);
    expect(value.total).toBe(11000);
  });

  it('drops empty seller groups and excludes problem lines from totals', () => {
    const value = cart();
    removeLine(value, CHAIR);
    expect(value.sellers).toHaveLength(1);
    findLine(value, LAMP)!.problem = 'UNAVAILABLE';
    setLineQuantity(value, LAMP, 2);
    expect(value.total).toBe(0);
    expect(value.checkoutReady).toBe(false);
  });
});
