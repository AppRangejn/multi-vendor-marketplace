import { Injectable } from '@nestjs/common';
import { JOB, PAYMENT_RULES, QUEUE } from '#common/constants/index.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';
import { PaymentsService } from '../services/payments.service.js';

@Injectable()
export class PaymentTimeoutJob implements ScheduledJob {
  readonly name = JOB.PAYMENT_TIMEOUT_SWEEP;
  readonly queue = QUEUE.PAYMENTS;
  readonly everyMs = PAYMENT_RULES.PENDING_SWEEP_INTERVAL_MS;

  constructor(private readonly payments: PaymentsService) {}

  async run(): Promise<void> {
    await this.payments.expireStale();
  }
}
