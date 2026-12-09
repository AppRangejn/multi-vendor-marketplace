import { API_TAG } from '@/constants/api';
import { NOTIFICATION_KIND, WS_SERVER_EVENT } from '@/constants/realtime';
import { useAppDispatch } from '@/hooks/store';
import { baseApi } from '@/store/api/base.api';
import type { NotificationData } from '@/types/realtime';
import { useRealtimeEvent } from './hooks';

type Tag = Parameters<typeof baseApi.util.invalidateTags>[0][number];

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
  useRealtimeEvent(WS_SERVER_EVENT.SELLER_ORDER_CREATED, () =>
    invalidate([API_TAG.SELLER_ORDERS, API_TAG.FINANCE]),
  );
  useRealtimeEvent<NotificationData>(
    WS_SERVER_EVENT.NOTIFICATION,
    ({ data }) => {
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
