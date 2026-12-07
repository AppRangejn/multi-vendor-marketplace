import {
  REFUNDABLE_STATUSES,
  SELLER_CANCELLABLE_STATUSES,
  SELLER_ORDER_STATUS,
  SELLER_ORDER_TRANSITIONS,
  type SellerOrderStatus,
} from './order.constants.js';

const statusesThatCanBecome = (target: SellerOrderStatus) =>
  (Object.keys(SELLER_ORDER_TRANSITIONS) as SellerOrderStatus[]).filter(
    (status) => SELLER_ORDER_TRANSITIONS[status].includes(target),
  );

describe('seller order state machine', () => {
  it('allows refunds exactly where the state machine can reach REFUNDED', () => {
    expect([...REFUNDABLE_STATUSES].sort()).toEqual(
      statusesThatCanBecome(SELLER_ORDER_STATUS.REFUNDED).sort(),
    );
  });

  it('lets sellers cancel only statuses that can transition to CANCELLED', () => {
    for (const status of SELLER_CANCELLABLE_STATUSES) {
      expect(SELLER_ORDER_TRANSITIONS[status]).toContain(
        SELLER_ORDER_STATUS.CANCELLED,
      );
    }
  });

  it('keeps unshipped orders cancellable but not refundable', () => {
    for (const status of [
      SELLER_ORDER_STATUS.NEW,
      SELLER_ORDER_STATUS.PROCESSING,
    ]) {
      expect(REFUNDABLE_STATUSES).not.toContain(status);
      expect(SELLER_ORDER_TRANSITIONS[status]).toContain(
        SELLER_ORDER_STATUS.CANCELLED,
      );
    }
  });

  it('has no transitions out of terminal statuses', () => {
    for (const status of [
      SELLER_ORDER_STATUS.CANCELLED,
      SELLER_ORDER_STATUS.REFUNDED,
    ]) {
      expect(SELLER_ORDER_TRANSITIONS[status]).toEqual([]);
    }
  });
});
