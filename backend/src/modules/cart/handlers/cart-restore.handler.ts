import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import {
  CartRestoreService,
  type FailedOrder,
} from '../services/cart-restore.service.js';

type OrderPaymentFailedPayload = FailedOrder & Record<string, unknown>;

@Injectable()
export class CartRestoreHandler implements DomainEventHandler<OrderPaymentFailedPayload> {
  readonly consumer = 'cart.restore-after-failed-payment';
  readonly queue = QUEUE.CART;
  readonly events = [DOMAIN_EVENT.ORDER_PAYMENT_FAILED];

  constructor(
    private readonly inbox: InboxService,
    private readonly restorer: CartRestoreService,
  ) {}

  async handle(event: DomainEvent<OrderPaymentFailedPayload>): Promise<void> {
    await this.inbox.processOnce(this.consumer, event, async (tx) => {
      await this.restorer.restore(tx, event.payload);
    });
  }
}
