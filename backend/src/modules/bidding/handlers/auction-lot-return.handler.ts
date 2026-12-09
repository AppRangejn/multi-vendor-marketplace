import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { AuctionSchedulerService } from '../services/auction-scheduler.service.js';

interface SellerOrderRefundedPayload extends Record<string, unknown> {
  restocked?: boolean;
  items: { productId: string; isAuctionWin?: boolean }[];
}

@Injectable()
export class AuctionLotReturnHandler implements DomainEventHandler<SellerOrderRefundedPayload> {
  readonly consumer = 'bidding.auction-lot-return';
  readonly queue = QUEUE.BIDDING;
  readonly events = [DOMAIN_EVENT.SELLER_ORDER_REFUNDED];

  constructor(
    private readonly inbox: InboxService,
    private readonly scheduler: AuctionSchedulerService,
  ) {}

  async handle(event: DomainEvent<SellerOrderRefundedPayload>): Promise<void> {
    if (!event.payload.restocked) return;
    const lots = event.payload.items.filter((item) => item.isAuctionWin);
    if (lots.length === 0) return;
    await this.inbox.processOnce(this.consumer, event, async (tx) => {
      for (const lot of lots) await this.scheduler.returnLot(tx, lot.productId);
    });
  }
}
