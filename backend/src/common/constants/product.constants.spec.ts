import {
  AUCTION_TERMS_EDITABLE_STATUSES,
  PRODUCT_EDITABLE_STATUSES,
  PRODUCT_SUBMITTABLE_STATUSES,
  PRODUCT_STATUS,
  PRODUCT_TRANSITIONS,
} from './product.constants.js';

describe('product state machine', () => {
  it('only lets admins publish products that went through moderation', () => {
    const canBecomeActive = Object.entries(PRODUCT_TRANSITIONS)
      .filter(([, targets]) => targets.includes(PRODUCT_STATUS.ACTIVE))
      .map(([status]) => status);
    expect(canBecomeActive).toEqual([PRODUCT_STATUS.PENDING_MODERATION]);
  });

  it('freezes products while they are under review', () => {
    expect(PRODUCT_EDITABLE_STATUSES).not.toContain(
      PRODUCT_STATUS.PENDING_MODERATION,
    );
  });

  it('never lets auction terms change on a live listing', () => {
    expect(AUCTION_TERMS_EDITABLE_STATUSES).not.toContain(
      PRODUCT_STATUS.ACTIVE,
    );
    for (const status of AUCTION_TERMS_EDITABLE_STATUSES) {
      expect(PRODUCT_EDITABLE_STATUSES).toContain(status);
    }
  });

  it('lets every non-active status be resubmitted for moderation', () => {
    expect(PRODUCT_SUBMITTABLE_STATUSES).not.toContain(PRODUCT_STATUS.ACTIVE);
    for (const status of PRODUCT_SUBMITTABLE_STATUSES) {
      expect(PRODUCT_TRANSITIONS[status]).toContain(
        PRODUCT_STATUS.PENDING_MODERATION,
      );
    }
  });
});
