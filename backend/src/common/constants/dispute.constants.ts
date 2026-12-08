import {
  SELLER_ORDER_STATUS,
  type SellerOrderStatus,
} from './order.constants.js';

const DAY = 24 * 60 * 60_000;

export const DISPUTE_STATUS = {
  OPEN: 'OPEN',
  UNDER_REVIEW: 'UNDER_REVIEW',
  RESOLVED: 'RESOLVED',
} as const;
export type DisputeStatus =
  (typeof DISPUTE_STATUS)[keyof typeof DISPUTE_STATUS];

export const DISPUTE_ACTIVE_STATUSES: readonly DisputeStatus[] = [
  DISPUTE_STATUS.OPEN,
  DISPUTE_STATUS.UNDER_REVIEW,
];

export const DISPUTE_RESOLUTION = {
  FULL_REFUND: 'FULL_REFUND',
  PARTIAL_REFUND: 'PARTIAL_REFUND',
  REJECTED: 'REJECTED',
} as const;
export type DisputeResolution =
  (typeof DISPUTE_RESOLUTION)[keyof typeof DISPUTE_RESOLUTION];

export const DISPUTE_RULES = {
  OPEN_WINDOW_MS: 14 * DAY,
  REASON_MAX_LENGTH: 2000,
  NOTE_MAX_LENGTH: 2000,
} as const;

export const DISPUTABLE_STATUSES: readonly SellerOrderStatus[] = [
  SELLER_ORDER_STATUS.SHIPPED,
  SELLER_ORDER_STATUS.COMPLETED,
];
