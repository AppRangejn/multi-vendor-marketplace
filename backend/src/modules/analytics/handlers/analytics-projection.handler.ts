import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { AnalyticsProjectionService } from '../services/analytics-projection.service.js';

@Injectable()
export class AnalyticsProjectionHandler implements DomainEventHandler {
  readonly consumer = 'analytics.projection';
  readonly queue = QUEUE.ANALYTICS;
  readonly events = [
    DOMAIN_EVENT.CART_CREATED,
    DOMAIN_EVENT.ORDER_PLACED,
    DOMAIN_EVENT.PAYMENT_CAPTURED,
    DOMAIN_EVENT.SELLER_ORDER_CREATED,
    DOMAIN_EVENT.SELLER_ORDER_REFUNDED,
  ];

  constructor(
    private readonly inbox: InboxService,
    private readonly projection: AnalyticsProjectionService,
  ) {}

  async handle(event: DomainEvent): Promise<void> {
    await this.inbox.processOnce(this.consumer, event, (tx) =>
      this.projection.project(event, tx),
    );
  }
}
