import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { PaymentsService } from '../services/payments.service.js';

@Injectable()
export class PaymentChargeHandler implements DomainEventHandler {
  readonly consumer = 'payments.charge';
  readonly queue = QUEUE.PAYMENTS;
  readonly events = [DOMAIN_EVENT.ORDER_PLACED];

  constructor(private readonly payments: PaymentsService) {}

  async handle(event: DomainEvent): Promise<void> {
    await this.payments.charge(event.aggregateId);
  }
}
