import {
  ERROR_CODE,
  SELLER_CANCELLABLE_STATUSES,
} from '#common/constants/index.js';
import {
  aggregateOrderStatus,
  assertSellerOrderTransition,
} from './order-status.js';

describe('aggregateOrderStatus', () => {
  it.each([
    [['PENDING_PAYMENT', 'PENDING_PAYMENT'], 'PENDING_PAYMENT'],
    [['NEW', 'NEW'], 'NEW'],
    [['NEW', 'PROCESSING'], 'PROCESSING'],
    [['PROCESSING', 'SHIPPED'], 'PARTIALLY_SHIPPED'],
    [['NEW', 'COMPLETED'], 'PARTIALLY_SHIPPED'],
    [['SHIPPED', 'COMPLETED'], 'SHIPPED'],
    [['COMPLETED', 'COMPLETED'], 'COMPLETED'],
    [['COMPLETED', 'CANCELLED'], 'COMPLETED'],
    [['SHIPPED', 'CANCELLED', 'NEW'], 'PARTIALLY_SHIPPED'],
    [['CANCELLED', 'CANCELLED'], 'CANCELLED'],
    [['CANCELLED', 'REFUNDED'], 'REFUNDED'],
    [['NEW', 'REFUNDED'], 'NEW'],
  ] as const)('%j -> %s', (statuses, expected) => {
    expect(aggregateOrderStatus(statuses)).toBe(expected);
  });
});

describe('assertSellerOrderTransition', () => {
  it('allows the seller flow New -> Processing -> Shipped -> Completed', () => {
    expect(() =>
      assertSellerOrderTransition('NEW', 'PROCESSING'),
    ).not.toThrow();
    expect(() =>
      assertSellerOrderTransition('PROCESSING', 'SHIPPED'),
    ).not.toThrow();
    expect(() =>
      assertSellerOrderTransition('SHIPPED', 'COMPLETED'),
    ).not.toThrow();
  });

  it('rejects skipping or reversing steps', () => {
    expect(() => assertSellerOrderTransition('NEW', 'COMPLETED')).toThrow(
      expect.objectContaining({ code: ERROR_CODE.INVALID_STATUS_TRANSITION }),
    );
    expect(() =>
      assertSellerOrderTransition('SHIPPED', 'PROCESSING'),
    ).toThrow();
  });

  it('limits seller cancellation to unshipped paid orders', () => {
    expect(() =>
      assertSellerOrderTransition(
        'PENDING_PAYMENT',
        'CANCELLED',
        SELLER_CANCELLABLE_STATUSES,
      ),
    ).toThrow();
    expect(() =>
      assertSellerOrderTransition(
        'SHIPPED',
        'CANCELLED',
        SELLER_CANCELLABLE_STATUSES,
      ),
    ).toThrow();
    expect(() =>
      assertSellerOrderTransition(
        'PROCESSING',
        'CANCELLED',
        SELLER_CANCELLABLE_STATUSES,
      ),
    ).not.toThrow();
  });
});
