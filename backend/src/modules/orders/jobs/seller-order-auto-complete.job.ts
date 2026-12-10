import { Injectable } from '@nestjs/common';
import {
  JOB,
  QUEUE,
  SELLER_ORDER_AUTO_COMPLETE,
} from '#common/constants/index.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';
import { SellerOrderCompletionService } from '../services/seller-order-completion.service.js';

@Injectable()
export class SellerOrderAutoCompleteJob implements ScheduledJob {
  readonly name = JOB.SELLER_ORDER_AUTO_COMPLETE;
  readonly queue = QUEUE.ORDERS;
  readonly everyMs = SELLER_ORDER_AUTO_COMPLETE.INTERVAL_MS;

  constructor(private readonly completion: SellerOrderCompletionService) {}

  async run(): Promise<void> {
    await this.completion.completeOverdue();
  }
}
