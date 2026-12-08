import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { OrderPaymentService } from '../services/order-payment.service.js';

interface PaymentOutcomePayload extends Record<string, unknown> {
  orderId: string;
}

@Injectable()
export class OrderPaymentHandler implements DomainEventHandler<PaymentOutcomePayload> {
  readonly consumer = 'orders.payment-outcome';
  readonly queue = QUEUE.ORDERS;
  readonly events = [
    DOMAIN_EVENT.PAYMENT_CAPTURED,
    DOMAIN_EVENT.PAYMENT_FAILED,
  ];

  constructor(
    private readonly inbox: InboxService,
    private readonly payments: OrderPaymentService,
  ) {}

  async handle(event: DomainEvent<PaymentOutcomePayload>): Promise<void> {
    const { orderId } = event.payload;
    await this.inbox.processOnce(this.consumer, event, (tx) =>
      event.type === DOMAIN_EVENT.PAYMENT_CAPTURED
        ? this.payments.markPaid(tx, orderId)
        : this.payments.markFailed(tx, orderId),
    );
  }
}
