const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const PAYMENT_STATUS = {
  PENDING: 'PENDING',
  CAPTURED: 'CAPTURED',
  FAILED: 'FAILED',
} as const;
export type PaymentStatus =
  (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export const LEDGER_ENTRY_TYPE = {
  SALE: 'SALE',
  COMMISSION: 'COMMISSION',
  REFUND: 'REFUND',
  COMMISSION_REVERSAL: 'COMMISSION_REVERSAL',
  PAYOUT: 'PAYOUT',
} as const;
export type LedgerEntryType =
  (typeof LEDGER_ENTRY_TYPE)[keyof typeof LEDGER_ENTRY_TYPE];

export const PAYOUT_STATUS = {
  PENDING: 'PENDING',
  PAID: 'PAID',
  FAILED: 'FAILED',
} as const;
export type PayoutStatus = (typeof PAYOUT_STATUS)[keyof typeof PAYOUT_STATUS];

export const PAYMENT_RULES = {
  PENDING_TIMEOUT_MS: 15 * MINUTE,
  PENDING_SWEEP_INTERVAL_MS: MINUTE,
  PAYOUT_HOLD_MS: 14 * DAY,
  PAYOUT_SETTLE_INTERVAL_MS: 60 * MINUTE,
  GATEWAY_TIMEOUT_MS: 10_000,
  SWEEP_BATCH_SIZE: 100,
} as const;

export const PAYMENT_FAILURE_REASON = {
  DECLINED: 'declined',
  TIMEOUT: 'payment_timeout',
} as const;

export const PAYMENT_CANCEL_REASON = 'Payment failed';

export const GATEWAY_RESULT = {
  CAPTURED: 'captured',
  DECLINED: 'declined',
} as const;
export type GatewayResult =
  (typeof GATEWAY_RESULT)[keyof typeof GATEWAY_RESULT];

export const REFUND_LIMITS = {
  MAX_LINES: 50,
  REASON_MAX_LENGTH: 1_000,
} as const;

export const REFUND_KIND = {
  ITEMS: 'items',
  CANCELLATION: 'cancellation',
  DISPUTE: 'dispute',
} as const;
export type RefundKind = (typeof REFUND_KIND)[keyof typeof REFUND_KIND];
