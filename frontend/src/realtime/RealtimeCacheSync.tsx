import { API_TAG } from '@/constants/api';
import { NOTIFICATION_KIND, WS_SERVER_EVENT } from '@/constants/realtime';
import { useAppDispatch } from '@/hooks/store';
import { baseApi } from '@/store/api/base.api';
import {
  SELLER_AUCTIONS,
  SELLER_DASHBOARD_TAG,
  SELLER_PRODUCTS_LIST_TAG,
  sellerApi,
} from '@/store/api/seller.api';
import type { AuctionLiveData } from '@/types/auction';
import type { NotificationData } from '@/types/realtime';
import { applyAuctionUpdate } from '@/utils/seller-dashboard';
import { useRealtimeEvent } from './hooks';

type Tag = Parameters<typeof baseApi.util.invalidateTags>[0][number];

const SELLER_KINDS = new Set<string>([
  NOTIFICATION_KIND.SELLER_APPROVED,
  NOTIFICATION_KIND.SELLER_REJECTED,
]);

const ORDER_KINDS = new Set<string>([
  NOTIFICATION_KIND.PAYMENT_FAILED,
  NOTIFICATION_KIND.ORDER_REFUNDED,
  NOTIFICATION_KIND.DISPUTE_RESOLVED,
  NOTIFICATION_KIND.DISPUTE_OPENED,
  NOTIFICATION_KIND.AUCTION_WON,
]);

const orderTags = (orderId: unknown): Tag[] => [
  { type: API_TAG.ORDERS, id: 'LIST' },
  ...(typeof orderId === 'string'
    ? [{ type: API_TAG.ORDERS, id: orderId }]
    : []),
];

export function RealtimeCacheSync() {
  const dispatch = useAppDispatch();
  const invalidate = (tags: Tag[]) =>
    dispatch(baseApi.util.invalidateTags(tags));

  useRealtimeEvent<{ orderId?: string }>(
    WS_SERVER_EVENT.ORDER_UPDATED,
    ({ data }) =>
      invalidate([
        ...orderTags(data.orderId),
        API_TAG.SELLER_ORDERS,
        API_TAG.FINANCE,
      ]),
  );
  useRealtimeEvent(WS_SERVER_EVENT.CART_UPDATED, () =>
    invalidate([API_TAG.CART]),
  );
  useRealtimeEvent(WS_SERVER_EVENT.SELLER_ORDER_CREATED, () =>
    invalidate([API_TAG.SELLER_ORDERS, API_TAG.FINANCE, API_TAG.ANALYTICS]),
  );
  useRealtimeEvent<AuctionLiveData>(
    WS_SERVER_EVENT.AUCTION_UPDATED,
    ({ data }) => {
      let refetchDashboard = false;
      dispatch(
        sellerApi.util.updateQueryData(
          'getSellerDashboard',
          undefined,
          (dashboard) => {
            refetchDashboard = applyAuctionUpdate(dashboard, data);
          },
        ),
      );
      invalidate(
        refetchDashboard
          ? [SELLER_AUCTIONS, SELLER_DASHBOARD_TAG]
          : [SELLER_AUCTIONS],
      );
    },
  );
  useRealtimeEvent(WS_SERVER_EVENT.STOCK_UPDATED, () =>
    invalidate([SELLER_PRODUCTS_LIST_TAG]),
  );
  useRealtimeEvent<NotificationData>(
    WS_SERVER_EVENT.NOTIFICATION,
    ({ data }) => {
      if (SELLER_KINDS.has(data.kind)) invalidate([API_TAG.SELLER_APPLICATION]);
      if (!ORDER_KINDS.has(data.kind)) return;
      invalidate([
        ...orderTags(data.orderId),
        API_TAG.DISPUTES,
        API_TAG.SELLER_ORDERS,
        API_TAG.AUCTIONS,
      ]);
    },
  );

  return null;
}
