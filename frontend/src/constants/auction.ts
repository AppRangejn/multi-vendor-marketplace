export const AUCTION_STATUS = {
  SCHEDULED: 'SCHEDULED',
  ACTIVE: 'ACTIVE',
  AWAITING_CHECKOUT: 'AWAITING_CHECKOUT',
  SOLD: 'SOLD',
  UNSOLD: 'UNSOLD',
  CHECKOUT_EXPIRED: 'CHECKOUT_EXPIRED',
} as const;

export type AuctionStatus =
  (typeof AUCTION_STATUS)[keyof typeof AUCTION_STATUS];

export const AUCTION_STATUS_LABEL: Readonly<Record<AuctionStatus, string>> = {
  [AUCTION_STATUS.SCHEDULED]: 'Скоро старт',
  [AUCTION_STATUS.ACTIVE]: 'Йдуть торги',
  [AUCTION_STATUS.AWAITING_CHECKOUT]: 'Очікує оплати переможцем',
  [AUCTION_STATUS.SOLD]: 'Продано',
  [AUCTION_STATUS.UNSOLD]: 'Не продано',
  [AUCTION_STATUS.CHECKOUT_EXPIRED]: 'Переможець не оплатив',
};

export const AUCTION_STATUS_COLOR: Readonly<
  Record<AuctionStatus, 'default' | 'success' | 'warning' | 'info' | 'error'>
> = {
  [AUCTION_STATUS.SCHEDULED]: 'info',
  [AUCTION_STATUS.ACTIVE]: 'success',
  [AUCTION_STATUS.AWAITING_CHECKOUT]: 'warning',
  [AUCTION_STATUS.SOLD]: 'default',
  [AUCTION_STATUS.UNSOLD]: 'default',
  [AUCTION_STATUS.CHECKOUT_EXPIRED]: 'error',
};

export const BID_QUICK_STEPS = [1, 2, 5] as const;
export const COUNTDOWN_TICK_MS = 1_000;
