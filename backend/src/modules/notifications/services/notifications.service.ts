import { Injectable } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  NOTIFICATION_AUDIENCE,
  NOTIFICATION_KIND,
  ORDER_STATUS,
  PRODUCT_STATUS,
  WS_ROOM,
  WS_SERVER_EVENT,
  type NotificationKind,
  type WsServerEvent,
} from '#common/constants/index.js';
import type {
  DomainEvent,
  EventPayload,
} from '#common/types/domain-event.interface.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { auctionOwnerId } from '#modules/bidding/services/auction-owner.js';
import type {
  RealtimeMessage,
  RealtimePush,
} from '#infrastructure/realtime/realtime.publisher.js';

const AUCTION_PUBLIC_FIELDS = [
  'productId',
  'status',
  'round',
  'currentPrice',
  'minNextBid',
  'bidsCount',
  'endsAt',
  'checkoutDeadline',
] as const;

const CART_RESTORED_FIELDS = ['cartId', 'orderId', 'productIds'] as const;

const PRODUCT_PUBLIC_FIELDS = [
  'productId',
  'status',
  'stock',
  'price',
] as const;

const pick = (payload: EventPayload, fields: readonly string[]) =>
  Object.fromEntries(
    fields.filter((field) => field in payload).map((f) => [f, payload[f]]),
  );

const text = (payload: EventPayload, field: string): string | undefined =>
  typeof payload[field] === 'string' ? payload[field] : undefined;

const userOf = (payload: EventPayload): string | undefined => {
  const userId = text(payload, 'userId');
  return userId && WS_ROOM.user(userId);
};

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async pushesFor(event: DomainEvent): Promise<RealtimePush[]> {
    const p = event.payload;
    const message = (data: EventPayload): RealtimeMessage => ({
      id: event.id,
      type: event.type,
      version: event.aggregateVersion,
      occurredAt: event.occurredAt,
      data,
    });
    const push = (
      rooms: (string | undefined)[],
      wsEvent: WsServerEvent,
      data: EventPayload,
    ): RealtimePush => ({
      rooms: rooms.filter((room): room is string => room !== undefined),
      event: wsEvent,
      message: message(data),
    });
    const notify = (
      userId: string | undefined,
      kind: NotificationKind,
      data: EventPayload,
    ): RealtimePush =>
      push([userId && WS_ROOM.user(userId)], WS_SERVER_EVENT.NOTIFICATION, {
        kind,
        ...data,
      });
    const seller = text(p, 'sellerId');
    const sellerRoom = seller && WS_ROOM.seller(seller);

    switch (event.type) {
      case DOMAIN_EVENT.PRODUCT_STOCK_CHANGED:
      case DOMAIN_EVENT.PRODUCT_UPDATED:
      case DOMAIN_EVENT.PRODUCT_DELETED: {
        if (event.aggregateType !== AGGREGATE.PRODUCT) return [];
        return [
          push(
            [WS_ROOM.product(event.aggregateId), sellerRoom],
            WS_SERVER_EVENT.STOCK_UPDATED,
            {
              ...pick(p, PRODUCT_PUBLIC_FIELDS),
              available:
                event.type !== DOMAIN_EVENT.PRODUCT_DELETED &&
                p.status === PRODUCT_STATUS.ACTIVE,
            },
          ),
        ];
      }

      case DOMAIN_EVENT.AUCTION_BID_PLACED:
      case DOMAIN_EVENT.AUCTION_WON:
      case DOMAIN_EVENT.AUCTION_UNSOLD:
      case DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED:
      case DOMAIN_EVENT.AUCTION_RELISTED: {
        const pushes: RealtimePush[] = [
          {
            ...push(
              [WS_ROOM.auction(event.aggregateId), sellerRoom],
              WS_SERVER_EVENT.AUCTION_UPDATED,
              pick(p, AUCTION_PUBLIC_FIELDS),
            ),
            ownerId: auctionOwnerId(p),
          },
        ];
        const lot = { productId: event.aggregateId };
        const previousLeader = text(p, 'previousLeaderId');
        if (
          event.type === DOMAIN_EVENT.AUCTION_BID_PLACED &&
          previousLeader &&
          previousLeader !== text(p, 'bidderId')
        ) {
          pushes.push(
            notify(previousLeader, NOTIFICATION_KIND.AUCTION_OUTBID, {
              ...lot,
              currentPrice: p.currentPrice,
              minNextBid: p.minNextBid,
            }),
          );
        }
        if (event.type === DOMAIN_EVENT.AUCTION_WON) {
          pushes.push(
            notify(text(p, 'winnerId'), NOTIFICATION_KIND.AUCTION_WON, {
              ...lot,
              amount: p.amount,
              checkoutDeadline: p.checkoutDeadline,
            }),
          );
        }
        if (event.type === DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED) {
          pushes.push(
            notify(
              text(p, 'previousWinnerId'),
              NOTIFICATION_KIND.AUCTION_CHECKOUT_EXPIRED,
              lot,
            ),
          );
        }
        return pushes;
      }

      case DOMAIN_EVENT.SELLER_ORDER_CREATED: {
        const customer = text(p, 'customerId');
        return [
          push([sellerRoom], WS_SERVER_EVENT.SELLER_ORDER_CREATED, {
            sellerOrderId: p.sellerOrderId,
            orderId: p.orderId,
            status: p.status,
            subtotal: p.subtotal,
            commissionAmount: p.commissionAmount,
            items: p.items,
          }),
          push(
            [customer && WS_ROOM.user(customer)],
            WS_SERVER_EVENT.ORDER_UPDATED,
            {
              orderId: p.orderId,
              sellerOrderId: p.sellerOrderId,
              sellerOrderStatus: p.status,
              orderStatus: p.orderStatus,
            },
          ),
        ];
      }

      case DOMAIN_EVENT.SELLER_ORDER_STATUS_CHANGED: {
        const customer = text(p, 'customerId');
        return [
          push(
            [customer && WS_ROOM.user(customer), sellerRoom],
            WS_SERVER_EVENT.ORDER_UPDATED,
            {
              orderId: p.orderId,
              sellerOrderId: p.sellerOrderId,
              previousStatus: p.from,
              sellerOrderStatus: p.to,
              orderStatus: p.orderStatus,
            },
          ),
        ];
      }

      case DOMAIN_EVENT.SELLER_ORDER_REFUNDED: {
        const refund = {
          orderId: p.orderId,
          sellerOrderId: p.sellerOrderId,
          amount: p.amount,
          refundKind: p.kind,
        };
        return [
          push([sellerRoom], WS_SERVER_EVENT.ORDER_UPDATED, refund),
          notify(
            text(p, 'customerId'),
            NOTIFICATION_KIND.ORDER_REFUNDED,
            refund,
          ),
        ];
      }

      case DOMAIN_EVENT.PAYMENT_FAILED: {
        const orderId = text(p, 'orderId');
        if (!orderId) return [];
        const order = await this.prisma.order.findUnique({
          where: { id: orderId },
          select: { customerId: true },
        });
        if (!order) return [];
        const data = { orderId, orderStatus: ORDER_STATUS.PAYMENT_FAILED };
        return [
          push(
            [WS_ROOM.user(order.customerId)],
            WS_SERVER_EVENT.ORDER_UPDATED,
            data,
          ),
          notify(order.customerId, NOTIFICATION_KIND.PAYMENT_FAILED, {
            ...data,
            reason: p.reason,
          }),
        ];
      }

      case DOMAIN_EVENT.CART_RESTORED:
        return [
          push(
            [userOf(p)],
            WS_SERVER_EVENT.CART_UPDATED,
            pick(p, CART_RESTORED_FIELDS),
          ),
        ];

      case DOMAIN_EVENT.SELLER_APPROVED:
        return [
          notify(seller, NOTIFICATION_KIND.SELLER_APPROVED, {
            rolesChanged: true,
          }),
        ];

      case DOMAIN_EVENT.SELLER_REJECTED:
        return [
          notify(seller, NOTIFICATION_KIND.SELLER_REJECTED, {
            reason: p.reason,
          }),
        ];

      case DOMAIN_EVENT.DISPUTE_OPENED:
        return [
          notify(seller, NOTIFICATION_KIND.DISPUTE_OPENED, {
            disputeId: p.disputeId,
            orderId: p.orderId,
            sellerOrderId: p.sellerOrderId,
          }),
        ];

      case DOMAIN_EVENT.DISPUTE_RESOLVED: {
        const outcome = {
          disputeId: p.disputeId,
          orderId: p.orderId,
          sellerOrderId: p.sellerOrderId,
          resolution: p.resolution,
          refundAmount: p.refundAmount,
        };
        return [
          notify(text(p, 'customerId'), NOTIFICATION_KIND.DISPUTE_RESOLVED, {
            ...outcome,
            audience: NOTIFICATION_AUDIENCE.CUSTOMER,
          }),
          notify(seller, NOTIFICATION_KIND.DISPUTE_RESOLVED, {
            ...outcome,
            audience: NOTIFICATION_AUDIENCE.SELLER,
          }),
        ];
      }

      default:
        return [];
    }
  }
}
