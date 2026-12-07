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
} as const;
