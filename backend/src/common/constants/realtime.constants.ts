export const WS_NAMESPACE = '/realtime';

export const WS_CLIENT_EVENT = {
  SUBSCRIBE: 'subscribe',
  UNSUBSCRIBE: 'unsubscribe',
  AUTHENTICATE: 'authenticate',
} as const;

export const WS_SERVER_EVENT = {
  STOCK_UPDATED: 'stock.updated',
  AUCTION_UPDATED: 'auction.updated',
  ORDER_UPDATED: 'order.updated',
  SELLER_ORDER_CREATED: 'seller-order.created',
  CART_UPDATED: 'cart.updated',
  NOTIFICATION: 'notification',
  SESSION_EXPIRED: 'session.expired',
} as const;
export type WsServerEvent =
  (typeof WS_SERVER_EVENT)[keyof typeof WS_SERVER_EVENT];

export const WS_INTERNAL_EVENT = {
  SESSIONS_REVOKED: 'internal:sessions-revoked',
  OWNED_PUSH: 'internal:owned-push',
} as const;

export interface SessionsRevokedPayload {
  userId: string;
  revokedBefore: string;
}

export const WS_CHANNEL = {
  PRODUCT: 'product',
  AUCTION: 'auction',
} as const;
export type WsChannel = (typeof WS_CHANNEL)[keyof typeof WS_CHANNEL];

export const WS_ROOM = {
  product: (productId: string) => `product:${productId}`,
  auction: (auctionId: string) => `auction:${auctionId}`,
  user: (userId: string) => `user:${userId}`,
  seller: (sellerId: string) => `seller:${sellerId}`,
} as const;

export const WS_LIMITS = {
  MAX_SUBSCRIPTIONS: 50,
  PING_INTERVAL_MS: 25_000,
  PING_TIMEOUT_MS: 20_000,
  MAX_PAYLOAD_BYTES: 16_384,
} as const;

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
