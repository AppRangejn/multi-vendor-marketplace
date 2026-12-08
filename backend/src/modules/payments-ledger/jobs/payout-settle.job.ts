import { Injectable } from '@nestjs/common';
import { JOB, PAYMENT_RULES, QUEUE } from '#common/constants/index.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';
import { PayoutsService } from '../services/payouts.service.js';

@Injectable()
export class PayoutSettleJob implements ScheduledJob {
  readonly name = JOB.PAYOUT_SETTLE;
  readonly queue = QUEUE.PAYMENTS;
  readonly everyMs = PAYMENT_RULES.PAYOUT_SETTLE_INTERVAL_MS;

  constructor(private readonly payouts: PayoutsService) {}

  async run(): Promise<void> {
    await this.payouts.settle();
  }
}
