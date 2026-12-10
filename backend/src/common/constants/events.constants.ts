import { QUEUE, type QueueName } from './queue.constants.js';

export const DOMAIN_EVENT = {
  USER_EMAIL_VERIFICATION_REQUESTED: 'user.email_verification_requested',
  SELLER_APPROVED: 'seller.approved',
  SELLER_REJECTED: 'seller.rejected',
  CATEGORY_CHANGED: 'category.changed',
  PRODUCT_CREATED: 'product.created',
  PRODUCT_UPDATED: 'product.updated',
  PRODUCT_DELETED: 'product.deleted',
  PRODUCT_STOCK_CHANGED: 'product.stock_changed',
  CART_CREATED: 'cart.created',
  CART_RESTORED: 'cart.restored',
  ORDER_PLACED: 'order.placed',
  ORDER_PAYMENT_FAILED: 'order.payment_failed',
  PAYMENT_CAPTURED: 'payment.captured',
  PAYMENT_FAILED: 'payment.failed',
  SELLER_ORDER_CREATED: 'seller_order.created',
  SELLER_ORDER_STATUS_CHANGED: 'seller_order.status_changed',
  SELLER_ORDER_REFUNDED: 'seller_order.refunded',
  AUCTION_BID_PLACED: 'auction.bid_placed',
  AUCTION_WON: 'auction.won',
  AUCTION_UNSOLD: 'auction.unsold',
  AUCTION_CHECKOUT_EXPIRED: 'auction.checkout_expired',
  AUCTION_RELISTED: 'auction.relisted',
  REVIEW_CREATED: 'review.created',
  DISPUTE_OPENED: 'dispute.opened',
  DISPUTE_RESOLVED: 'dispute.resolved',
} as const;
export type DomainEventType = (typeof DOMAIN_EVENT)[keyof typeof DOMAIN_EVENT];

export const EVENT_ROUTING: Readonly<
  Record<DomainEventType, readonly QueueName[]>
> = {
  'user.email_verification_requested': [QUEUE.NOTIFICATIONS],
  'seller.approved': [QUEUE.NOTIFICATIONS],
  'seller.rejected': [QUEUE.NOTIFICATIONS],
  'category.changed': [QUEUE.SEARCH_SYNC, QUEUE.CACHE_INVALIDATION],
  'product.created': [QUEUE.SEARCH_SYNC, QUEUE.CACHE_INVALIDATION],
  'product.updated': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.NOTIFICATIONS,
  ],
  'product.deleted': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.CART,
    QUEUE.NOTIFICATIONS,
  ],
  'product.stock_changed': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.NOTIFICATIONS,
  ],
  'cart.created': [QUEUE.ANALYTICS],
  'cart.restored': [QUEUE.NOTIFICATIONS],
  'order.placed': [QUEUE.PAYMENTS, QUEUE.ANALYTICS],
  'order.payment_failed': [QUEUE.CART],
  'payment.captured': [QUEUE.ORDERS, QUEUE.ANALYTICS],
  'payment.failed': [QUEUE.ORDERS, QUEUE.NOTIFICATIONS],
  'seller_order.created': [
    QUEUE.PAYMENTS,
    QUEUE.BIDDING,
    QUEUE.NOTIFICATIONS,
    QUEUE.ANALYTICS,
  ],
  'seller_order.status_changed': [QUEUE.NOTIFICATIONS],
  'seller_order.refunded': [
    QUEUE.PAYMENTS,
    QUEUE.BIDDING,
    QUEUE.NOTIFICATIONS,
    QUEUE.ANALYTICS,
  ],
  'auction.bid_placed': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.NOTIFICATIONS,
  ],
  'auction.won': [QUEUE.CACHE_INVALIDATION, QUEUE.NOTIFICATIONS],
  'auction.unsold': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.NOTIFICATIONS,
  ],
  'auction.checkout_expired': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.NOTIFICATIONS,
  ],
  'auction.relisted': [
    QUEUE.SEARCH_SYNC,
    QUEUE.CACHE_INVALIDATION,
    QUEUE.NOTIFICATIONS,
  ],
  'review.created': [QUEUE.PRODUCTS],
  'dispute.opened': [QUEUE.NOTIFICATIONS],
  'dispute.resolved': [QUEUE.NOTIFICATIONS],
};

export const AGGREGATE = {
  USER: 'user',
  SELLER: 'seller',
  CATEGORY: 'category',
  PRODUCT: 'product',
  CART: 'cart',
  ORDER: 'order',
  SELLER_ORDER: 'seller_order',
  PAYMENT: 'payment',
  AUCTION: 'auction',
  REVIEW: 'review',
  DISPUTE: 'dispute',
} as const;
export type AggregateType = (typeof AGGREGATE)[keyof typeof AGGREGATE];

export const OUTBOX_DEFAULTS = {
  POLL_INTERVAL_MS: 200,
  BATCH_SIZE: 100,
  TRANSACTION_TIMEOUT_MS: 15_000,
  PUBLISH_TIMEOUT_MS: 5_000,
  PUBLISH_BUDGET_MS: 10_000,
  QUARANTINE_AFTER_ATTEMPTS: 20,
  LAST_ERROR_MAX_LENGTH: 2_000,
  PRUNE_INTERVAL_MS: 60 * 60_000,
  PUBLISHED_RETENTION_DAYS: 7,
  PROCESSED_RETENTION_DAYS: 30,
} as const;
