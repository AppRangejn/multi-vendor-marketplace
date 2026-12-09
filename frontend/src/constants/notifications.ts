import { NOTIFICATION_KIND, type NotificationKind } from './realtime';

export const NOTIFICATION_TEXT: Readonly<Record<NotificationKind, string>> = {
  [NOTIFICATION_KIND.AUCTION_OUTBID]: 'Вашу ставку перебили.',
  [NOTIFICATION_KIND.AUCTION_WON]:
    'Ви виграли аукціон! Оформіть покупку до дедлайну.',
  [NOTIFICATION_KIND.AUCTION_CHECKOUT_EXPIRED]:
    'Час на оплату виграного лота вийшов.',
  [NOTIFICATION_KIND.PAYMENT_FAILED]: 'Оплата замовлення не пройшла.',
  [NOTIFICATION_KIND.ORDER_REFUNDED]: 'Вам повернули кошти за замовлення.',
  [NOTIFICATION_KIND.SELLER_APPROVED]: 'Вашу заявку продавця схвалено!',
  [NOTIFICATION_KIND.SELLER_REJECTED]: 'Вашу заявку продавця відхилено.',
  [NOTIFICATION_KIND.DISPUTE_OPENED]: 'Покупець відкрив спір щодо замовлення.',
  [NOTIFICATION_KIND.DISPUTE_RESOLVED]: 'Спір щодо замовлення вирішено.',
};

export const NOTIFICATION_SEVERITY: Readonly<
  Record<NotificationKind, 'success' | 'info' | 'warning' | 'error'>
> = {
  [NOTIFICATION_KIND.AUCTION_OUTBID]: 'warning',
  [NOTIFICATION_KIND.AUCTION_WON]: 'success',
  [NOTIFICATION_KIND.AUCTION_CHECKOUT_EXPIRED]: 'error',
  [NOTIFICATION_KIND.PAYMENT_FAILED]: 'error',
  [NOTIFICATION_KIND.ORDER_REFUNDED]: 'info',
  [NOTIFICATION_KIND.SELLER_APPROVED]: 'success',
  [NOTIFICATION_KIND.SELLER_REJECTED]: 'warning',
  [NOTIFICATION_KIND.DISPUTE_OPENED]: 'warning',
  [NOTIFICATION_KIND.DISPUTE_RESOLVED]: 'info',
};

export const NOTIFICATION_HIDE_MS = 8_000;
