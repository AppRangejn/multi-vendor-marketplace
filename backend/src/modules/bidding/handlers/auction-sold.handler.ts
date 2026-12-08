import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { AuctionSchedulerService } from '../services/auction-scheduler.service.js';

interface SellerOrderCreatedPayload extends Record<string, unknown> {
  items: { productId: string; isAuctionWin: boolean }[];
}

@Injectable()
export class AuctionSoldHandler implements DomainEventHandler<SellerOrderCreatedPayload> {
  readonly consumer = 'bidding.auction-sold';
  readonly queue = QUEUE.BIDDING;
  readonly events = [DOMAIN_EVENT.SELLER_ORDER_CREATED];

  constructor(
    private readonly inbox: InboxService,
    private readonly scheduler: AuctionSchedulerService,
  ) {}

  async handle(event: DomainEvent<SellerOrderCreatedPayload>): Promise<void> {
    const lots = event.payload.items.filter((item) => item.isAuctionWin);
    if (lots.length === 0) return;
    await this.inbox.processOnce(this.consumer, event, async (tx) => {
      for (const lot of lots) await this.scheduler.markSold(tx, lot.productId);
    });
  }
}
