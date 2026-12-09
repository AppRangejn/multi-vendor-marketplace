type ChipColor =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'info'
  | 'error';

export const ORDER_STATUS = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  NEW: 'NEW',
  PROCESSING: 'PROCESSING',
  PARTIALLY_SHIPPED: 'PARTIALLY_SHIPPED',
  SHIPPED: 'SHIPPED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const ORDER_STATUS_LABEL: Readonly<Record<OrderStatus, string>> = {
  [ORDER_STATUS.PENDING_PAYMENT]: 'Очікує оплати',
  [ORDER_STATUS.PAYMENT_FAILED]: 'Оплата не пройшла',
  [ORDER_STATUS.NEW]: 'Оплачено',
  [ORDER_STATUS.PROCESSING]: 'Обробляється',
  [ORDER_STATUS.PARTIALLY_SHIPPED]: 'Частково відправлено',
  [ORDER_STATUS.SHIPPED]: 'Відправлено',
  [ORDER_STATUS.COMPLETED]: 'Виконано',
  [ORDER_STATUS.CANCELLED]: 'Скасовано',
  [ORDER_STATUS.REFUNDED]: 'Повернено кошти',
};

export const ORDER_STATUS_COLOR: Readonly<Record<OrderStatus, ChipColor>> = {
  [ORDER_STATUS.PENDING_PAYMENT]: 'warning',
  [ORDER_STATUS.PAYMENT_FAILED]: 'error',
  [ORDER_STATUS.NEW]: 'info',
  [ORDER_STATUS.PROCESSING]: 'info',
  [ORDER_STATUS.PARTIALLY_SHIPPED]: 'primary',
  [ORDER_STATUS.SHIPPED]: 'primary',
  [ORDER_STATUS.COMPLETED]: 'success',
  [ORDER_STATUS.CANCELLED]: 'default',
  [ORDER_STATUS.REFUNDED]: 'default',
};

export const SELLER_ORDER_STATUS = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  NEW: 'NEW',
  PROCESSING: 'PROCESSING',
  SHIPPED: 'SHIPPED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
} as const;

export type SellerOrderStatus =
  (typeof SELLER_ORDER_STATUS)[keyof typeof SELLER_ORDER_STATUS];

export const SELLER_ORDER_STATUS_LABEL: Readonly<
  Record<SellerOrderStatus, string>
> = {
  [SELLER_ORDER_STATUS.PENDING_PAYMENT]: 'Очікує оплати',
  [SELLER_ORDER_STATUS.NEW]: 'Нове',
  [SELLER_ORDER_STATUS.PROCESSING]: 'Комплектується',
  [SELLER_ORDER_STATUS.SHIPPED]: 'Відправлено',
  [SELLER_ORDER_STATUS.COMPLETED]: 'Отримано',
  [SELLER_ORDER_STATUS.CANCELLED]: 'Скасовано',
  [SELLER_ORDER_STATUS.REFUNDED]: 'Повернено кошти',
};

export const SELLER_ORDER_STATUS_COLOR: Readonly<
  Record<SellerOrderStatus, ChipColor>
> = {
  [SELLER_ORDER_STATUS.PENDING_PAYMENT]: 'warning',
  [SELLER_ORDER_STATUS.NEW]: 'info',
  [SELLER_ORDER_STATUS.PROCESSING]: 'info',
  [SELLER_ORDER_STATUS.SHIPPED]: 'primary',
  [SELLER_ORDER_STATUS.COMPLETED]: 'success',
  [SELLER_ORDER_STATUS.CANCELLED]: 'default',
  [SELLER_ORDER_STATUS.REFUNDED]: 'default',
};

export const DISPUTABLE_STATUSES: readonly SellerOrderStatus[] = [
  SELLER_ORDER_STATUS.SHIPPED,
  SELLER_ORDER_STATUS.COMPLETED,
];

export const DISPUTE_STATUS = {
  OPEN: 'OPEN',
  UNDER_REVIEW: 'UNDER_REVIEW',
  RESOLVED: 'RESOLVED',
} as const;

export type DisputeStatus =
  (typeof DISPUTE_STATUS)[keyof typeof DISPUTE_STATUS];

export const DISPUTE_STATUS_LABEL: Readonly<Record<DisputeStatus, string>> = {
  [DISPUTE_STATUS.OPEN]: 'Відкрито',
  [DISPUTE_STATUS.UNDER_REVIEW]: 'На розгляді',
  [DISPUTE_STATUS.RESOLVED]: 'Вирішено',
};

export const DISPUTE_STATUS_COLOR: Readonly<Record<DisputeStatus, ChipColor>> =
  {
    [DISPUTE_STATUS.OPEN]: 'warning',
    [DISPUTE_STATUS.UNDER_REVIEW]: 'info',
    [DISPUTE_STATUS.RESOLVED]: 'success',
  };

export const DISPUTE_RESOLUTION = {
  FULL_REFUND: 'FULL_REFUND',
  PARTIAL_REFUND: 'PARTIAL_REFUND',
  REJECTED: 'REJECTED',
} as const;

export type DisputeResolution =
  (typeof DISPUTE_RESOLUTION)[keyof typeof DISPUTE_RESOLUTION];

export const DISPUTE_RESOLUTION_LABEL: Readonly<
  Record<DisputeResolution, string>
> = {
  [DISPUTE_RESOLUTION.FULL_REFUND]: 'Повне повернення',
  [DISPUTE_RESOLUTION.PARTIAL_REFUND]: 'Часткове повернення',
  [DISPUTE_RESOLUTION.REJECTED]: 'Відхилено',
};

export const ORDERS_PAGE_SIZE = 10;
export const DISPUTES_PAGE_SIZE = 20;
export const DISPUTES_LOOKUP_LIMIT = 100;
