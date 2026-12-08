export const QUEUE = {
  SEARCH_SYNC: 'search-sync',
  CACHE_INVALIDATION: 'cache-invalidation',
  NOTIFICATIONS: 'notifications',
  ORDERS: 'orders',
  PAYMENTS: 'payments',
  BIDDING: 'bidding',
  PRODUCTS: 'products',
  CART: 'cart',
  ANALYTICS: 'analytics',
} as const;
export type QueueName = (typeof QUEUE)[keyof typeof QUEUE];

export const JOB = {
  AUCTION_CLOSE: 'auction.close',
  AUCTION_CHECKOUT_EXPIRE: 'auction.checkout-expire',
  AUCTION_CLOSE_SWEEP: 'auction.close-sweep',
  PAYMENT_TIMEOUT_SWEEP: 'payment.timeout-sweep',
  SELLER_ORDER_PROCESS: 'seller-order.process',
  PAYOUT_SETTLE: 'payout.settle',
  SEARCH_REINDEX: 'search.reindex',
} as const;
export type JobName = (typeof JOB)[keyof typeof JOB];

export const JOB_QUEUE: Readonly<Partial<Record<JobName, QueueName>>> = {
  [JOB.PAYMENT_TIMEOUT_SWEEP]: QUEUE.PAYMENTS,
  [JOB.PAYOUT_SETTLE]: QUEUE.PAYMENTS,
  [JOB.AUCTION_CLOSE_SWEEP]: QUEUE.BIDDING,
  [JOB.AUCTION_CHECKOUT_EXPIRE]: QUEUE.BIDDING,
};

export const JOB_DEFAULTS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1_000 },
  removeOnComplete: { age: 60 * 60, count: 1_000 },
  removeOnFail: { age: 7 * 24 * 60 * 60 },
} as const;

export const JOB_RESULT = {
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;
export type JobResult = (typeof JOB_RESULT)[keyof typeof JOB_RESULT];

export const WORKER_CONCURRENCY: Readonly<Record<QueueName, number>> = {
  'search-sync': 5,
  'cache-invalidation': 10,
  notifications: 10,
  orders: 5,
  payments: 5,
  bidding: 5,
  products: 5,
  cart: 5,
  analytics: 2,
};
