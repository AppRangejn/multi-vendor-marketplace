export const WS_NAMESPACE = '/realtime';
export const WS_PATH = '/socket.io';

export const WS_CLIENT_EVENT = {
  SUBSCRIBE: 'subscribe',
  UNSUBSCRIBE: 'unsubscribe',
  AUTHENTICATE: 'authenticate',
} as const;

export const WS_SERVER_EVENT = {
  STOCK_UPDATED: 'stock.updated',
  AUCTION_UPDATED: 'auction.updated',
  ORDER_UPDATED: 'order.updated',
  CART_UPDATED: 'cart.updated',
  SELLER_ORDER_CREATED: 'seller-order.created',
  NOTIFICATION: 'notification',
  SESSION_EXPIRED: 'session.expired',
} as const;

export type WsServerEvent =
  (typeof WS_SERVER_EVENT)[keyof typeof WS_SERVER_EVENT];

export const WS_CHANNEL = {
  PRODUCT: 'product',
  AUCTION: 'auction',
} as const;

export type WsChannel = (typeof WS_CHANNEL)[keyof typeof WS_CHANNEL];

export const NOTIFICATION_KIND = {
  AUCTION_OUTBID: 'auction.outbid',
  AUCTION_WON: 'auction.won',
  AUCTION_CHECKOUT_EXPIRED: 'auction.checkout_expired',
  PAYMENT_FAILED: 'payment.failed',
  ORDER_REFUNDED: 'order.refunded',
  SELLER_APPROVED: 'seller.approved',
  SELLER_REJECTED: 'seller.rejected',
  DISPUTE_OPENED: 'dispute.opened',
  DISPUTE_RESOLVED: 'dispute.resolved',
} as const;

export type NotificationKind =
  (typeof NOTIFICATION_KIND)[keyof typeof NOTIFICATION_KIND];

export const NOTIFICATION_AUDIENCE = {
  CUSTOMER: 'customer',
  SELLER: 'seller',
} as const;

export const WS_AUTH_ERROR_CODES: ReadonlySet<string> = new Set([
  'UNAUTHORIZED',
  'ACCESS_TOKEN_INVALID',
]);

export const WS_LIMITS = {
  ACK_TIMEOUT_MS: 5_000,
  SEEN_MESSAGES: 1_000,
  RECONNECT_DELAY_MS: 1_000,
  RECONNECT_DELAY_MAX_MS: 10_000,
} as const;

export const CONNECTION_STATUS = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  RECONNECTING: 'reconnecting',
} as const;

export type ConnectionStatus =
  (typeof CONNECTION_STATUS)[keyof typeof CONNECTION_STATUS];
