import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { RealtimePublisher } from '#infrastructure/realtime/realtime.publisher.js';
import { NotificationsService } from '../services/notifications.service.js';

@Injectable()
export class RealtimePushHandler implements DomainEventHandler {
  readonly consumer = 'notifications.realtime';
  readonly queue = QUEUE.NOTIFICATIONS;
  readonly events = [
    DOMAIN_EVENT.PRODUCT_STOCK_CHANGED,
    DOMAIN_EVENT.PRODUCT_UPDATED,
    DOMAIN_EVENT.PRODUCT_DELETED,
    DOMAIN_EVENT.AUCTION_BID_PLACED,
    DOMAIN_EVENT.AUCTION_WON,
    DOMAIN_EVENT.AUCTION_UNSOLD,
    DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED,
    DOMAIN_EVENT.AUCTION_RELISTED,
    DOMAIN_EVENT.SELLER_ORDER_CREATED,
    DOMAIN_EVENT.SELLER_ORDER_STATUS_CHANGED,
    DOMAIN_EVENT.SELLER_ORDER_REFUNDED,
    DOMAIN_EVENT.PAYMENT_FAILED,
    DOMAIN_EVENT.CART_RESTORED,
    DOMAIN_EVENT.SELLER_APPROVED,
    DOMAIN_EVENT.SELLER_REJECTED,
    DOMAIN_EVENT.DISPUTE_OPENED,
    DOMAIN_EVENT.DISPUTE_RESOLVED,
  ];

  constructor(
    private readonly notifications: NotificationsService,
    private readonly publisher: RealtimePublisher,
  ) {}

  async handle(event: DomainEvent): Promise<void> {
    this.publisher.publish(await this.notifications.pushesFor(event));
  }
}
