import { Injectable } from '@nestjs/common';
import { AUCTION_RULES, JOB, QUEUE } from '#common/constants/index.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';
import { AuctionSchedulerService } from '../services/auction-scheduler.service.js';

@Injectable()
export class AuctionCheckoutExpireJob implements ScheduledJob {
  readonly name = JOB.AUCTION_CHECKOUT_EXPIRE;
  readonly queue = QUEUE.BIDDING;
  readonly everyMs = AUCTION_RULES.CHECKOUT_EXPIRE_INTERVAL_MS;

  constructor(private readonly scheduler: AuctionSchedulerService) {}

  async run(): Promise<void> {
    await this.scheduler.expireCheckouts();
  }
}
