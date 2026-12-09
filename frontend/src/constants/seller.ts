import { AUCTION_STATUS, type AuctionStatus } from './auction';
import { SELLER_ORDER_STATUS, type SellerOrderStatus } from './orders';

type ChipColor =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'info'
  | 'error';

export const SELLER_APPLICATION_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;

export type SellerApplicationStatus =
  (typeof SELLER_APPLICATION_STATUS)[keyof typeof SELLER_APPLICATION_STATUS];

export const PRODUCT_STATUS = {
  DRAFT: 'DRAFT',
  PENDING_MODERATION: 'PENDING_MODERATION',
  ACTIVE: 'ACTIVE',
  REJECTED: 'REJECTED',
  ARCHIVED: 'ARCHIVED',
} as const;

export type ProductStatus =
  (typeof PRODUCT_STATUS)[keyof typeof PRODUCT_STATUS];

export const PRODUCT_STATUS_LABEL: Readonly<Record<ProductStatus, string>> = {
  [PRODUCT_STATUS.DRAFT]: 'Чернетка',
  [PRODUCT_STATUS.PENDING_MODERATION]: 'На модерації',
  [PRODUCT_STATUS.ACTIVE]: 'Опубліковано',
  [PRODUCT_STATUS.REJECTED]: 'Відхилено',
  [PRODUCT_STATUS.ARCHIVED]: 'В архіві',
};

export const PRODUCT_STATUS_COLOR: Readonly<Record<ProductStatus, ChipColor>> =
  {
    [PRODUCT_STATUS.DRAFT]: 'default',
    [PRODUCT_STATUS.PENDING_MODERATION]: 'warning',
    [PRODUCT_STATUS.ACTIVE]: 'success',
    [PRODUCT_STATUS.REJECTED]: 'error',
    [PRODUCT_STATUS.ARCHIVED]: 'default',
  };

export const PRODUCT_EDITABLE_STATUSES: readonly ProductStatus[] = [
  PRODUCT_STATUS.DRAFT,
  PRODUCT_STATUS.ACTIVE,
  PRODUCT_STATUS.REJECTED,
  PRODUCT_STATUS.ARCHIVED,
];

export const AUCTION_TERMS_EDITABLE_STATUSES: readonly ProductStatus[] = [
  PRODUCT_STATUS.DRAFT,
  PRODUCT_STATUS.REJECTED,
  PRODUCT_STATUS.ARCHIVED,
];

export const PRODUCT_SUBMITTABLE_STATUSES: readonly ProductStatus[] = [
  PRODUCT_STATUS.DRAFT,
  PRODUCT_STATUS.REJECTED,
  PRODUCT_STATUS.ARCHIVED,
];

export const PRODUCT_ARCHIVABLE_STATUSES: readonly ProductStatus[] = [
  PRODUCT_STATUS.DRAFT,
  PRODUCT_STATUS.ACTIVE,
  PRODUCT_STATUS.REJECTED,
];

export const SELLER_ORDER_ACTION = {
  PROCESS: 'process',
  SHIP: 'ship',
  COMPLETE: 'complete',
} as const;

export type SellerOrderAction =
  (typeof SELLER_ORDER_ACTION)[keyof typeof SELLER_ORDER_ACTION];

export const NEXT_SELLER_ORDER_ACTION: Partial<
  Record<SellerOrderStatus, { action: SellerOrderAction; label: string }>
> = {
  [SELLER_ORDER_STATUS.NEW]: {
    action: SELLER_ORDER_ACTION.PROCESS,
    label: 'Взяти в роботу',
  },
  [SELLER_ORDER_STATUS.PROCESSING]: {
    action: SELLER_ORDER_ACTION.SHIP,
    label: 'Відправлено',
  },
  [SELLER_ORDER_STATUS.SHIPPED]: {
    action: SELLER_ORDER_ACTION.COMPLETE,
    label: 'Доставлено',
  },
};

export const SELLER_CANCELLABLE_STATUSES: readonly SellerOrderStatus[] = [
  SELLER_ORDER_STATUS.NEW,
  SELLER_ORDER_STATUS.PROCESSING,
];

export const REFUNDABLE_STATUSES: readonly SellerOrderStatus[] = [
  SELLER_ORDER_STATUS.NEW,
  SELLER_ORDER_STATUS.PROCESSING,
  SELLER_ORDER_STATUS.SHIPPED,
  SELLER_ORDER_STATUS.COMPLETED,
];

export const SELLER_VISIBLE_ORDER_STATUSES: readonly SellerOrderStatus[] = [
  SELLER_ORDER_STATUS.NEW,
  SELLER_ORDER_STATUS.PROCESSING,
  SELLER_ORDER_STATUS.SHIPPED,
  SELLER_ORDER_STATUS.COMPLETED,
  SELLER_ORDER_STATUS.CANCELLED,
  SELLER_ORDER_STATUS.REFUNDED,
];

export const LEDGER_ENTRY_TYPE = {
  SALE: 'SALE',
  COMMISSION: 'COMMISSION',
  REFUND: 'REFUND',
  COMMISSION_REVERSAL: 'COMMISSION_REVERSAL',
  PAYOUT: 'PAYOUT',
} as const;

export type LedgerEntryType =
  (typeof LEDGER_ENTRY_TYPE)[keyof typeof LEDGER_ENTRY_TYPE];

export const LEDGER_ENTRY_LABEL: Readonly<Record<LedgerEntryType, string>> = {
  [LEDGER_ENTRY_TYPE.SALE]: 'Продаж',
  [LEDGER_ENTRY_TYPE.COMMISSION]: 'Комісія платформи',
  [LEDGER_ENTRY_TYPE.REFUND]: 'Повернення',
  [LEDGER_ENTRY_TYPE.COMMISSION_REVERSAL]: 'Повернення комісії',
  [LEDGER_ENTRY_TYPE.PAYOUT]: 'Виплата',
};

export const PAYOUT_STATUS = {
  PENDING: 'PENDING',
  PAID: 'PAID',
  FAILED: 'FAILED',
} as const;

export type PayoutStatus = (typeof PAYOUT_STATUS)[keyof typeof PAYOUT_STATUS];

export const PAYOUT_STATUS_LABEL: Readonly<Record<PayoutStatus, string>> = {
  [PAYOUT_STATUS.PENDING]: 'Обробляється',
  [PAYOUT_STATUS.PAID]: 'Виплачено',
  [PAYOUT_STATUS.FAILED]: 'Помилка',
};

export const PAYOUT_STATUS_COLOR: Readonly<Record<PayoutStatus, ChipColor>> = {
  [PAYOUT_STATUS.PENDING]: 'warning',
  [PAYOUT_STATUS.PAID]: 'success',
  [PAYOUT_STATUS.FAILED]: 'error',
};

export const AUCTION_RELISTABLE_STATUSES: readonly AuctionStatus[] = [
  AUCTION_STATUS.UNSOLD,
  AUCTION_STATUS.CHECKOUT_EXPIRED,
];

export const SELLER_PAGE_SIZE = 20;
export const SALES_CHART_DAYS = 30;
