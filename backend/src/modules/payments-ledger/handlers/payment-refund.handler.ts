import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { PaymentsService } from '../services/payments.service.js';

interface RefundedPayload extends Record<string, unknown> {
  orderId: string;
  amount: number;
}

@Injectable()
export class PaymentRefundHandler implements DomainEventHandler<RefundedPayload> {
  readonly consumer = 'payments.refund';
  readonly queue = QUEUE.PAYMENTS;
  readonly events = [DOMAIN_EVENT.SELLER_ORDER_REFUNDED];

  constructor(private readonly payments: PaymentsService) {}

  handle(event: DomainEvent<RefundedPayload>): Promise<void> {
    return this.payments.refund({
      refundId: event.id,
      orderId: event.payload.orderId,
      amount: event.payload.amount,
    });
  }
}
