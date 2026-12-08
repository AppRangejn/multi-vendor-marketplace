import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { LedgerService, type SaleRecord } from '../services/ledger.service.js';

type SellerOrderCreatedPayload = SaleRecord & Record<string, unknown>;

@Injectable()
export class LedgerSaleHandler implements DomainEventHandler<SellerOrderCreatedPayload> {
  readonly consumer = 'ledger.seller-order-sale';
  readonly queue = QUEUE.PAYMENTS;
  readonly events = [DOMAIN_EVENT.SELLER_ORDER_CREATED];

  constructor(
    private readonly inbox: InboxService,
    private readonly ledger: LedgerService,
  ) {}

  async handle(event: DomainEvent<SellerOrderCreatedPayload>): Promise<void> {
    await this.inbox.processOnce(this.consumer, event, (tx) =>
      this.ledger.recordSale(tx, event.payload),
    );
  }
}
