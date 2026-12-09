import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { ProductEvents } from '#modules/products/services/product-events.js';
import { AuctionLotReturnHandler } from './handlers/auction-lot-return.handler.js';
import { AuctionSoldHandler } from './handlers/auction-sold.handler.js';
import { AuctionCheckoutExpireJob } from './jobs/auction-checkout-expire.job.js';
import { AuctionCloseJob } from './jobs/auction-close.job.js';
import { AuctionsRepository } from './repositories/auctions.repository.js';
import { AuctionSchedulerService } from './services/auction-scheduler.service.js';

@Module({
  providers: [
    AuctionsRepository,
    ProductEvents,
    AuctionSchedulerService,
    AuctionSoldHandler,
    AuctionLotReturnHandler,
    AuctionCloseJob,
    AuctionCheckoutExpireJob,
  ],
  exports: [AuctionSchedulerService],
})
export class BiddingWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly sold: AuctionSoldHandler,
    private readonly lotReturn: AuctionLotReturnHandler,
    private readonly close: AuctionCloseJob,
    private readonly expire: AuctionCheckoutExpireJob,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.sold);
    this.registry.register(this.lotReturn);
    this.registry.registerJob(this.close);
    this.registry.registerJob(this.expire);
  }
}
