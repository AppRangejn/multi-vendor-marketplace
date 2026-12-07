export const WS_NAMESPACE = '/realtime';

export const WS_CLIENT_EVENT = {
  SUBSCRIBE: 'subscribe',
  UNSUBSCRIBE: 'unsubscribe',
} as const;

export const WS_SERVER_EVENT = {
  STOCK_UPDATED: 'stock.updated',
  AUCTION_UPDATED: 'auction.updated',
  ORDER_UPDATED: 'order.updated',
  SELLER_ORDER_CREATED: 'seller-order.created',
  NOTIFICATION: 'notification',
} as const;
export type WsServerEvent =
  (typeof WS_SERVER_EVENT)[keyof typeof WS_SERVER_EVENT];

export const WS_ROOM = {
  product: (productId: string) => `product:${productId}`,
  auction: (auctionId: string) => `auction:${auctionId}`,
  user: (userId: string) => `user:${userId}`,
  seller: (sellerId: string) => `seller:${sellerId}`,
} as const;

export const WS_PUBLIC_ROOM_PREFIXES = ['product:', 'auction:'] as const;
