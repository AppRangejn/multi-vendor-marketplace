import { Injectable } from '@nestjs/common';
import {
  JOB,
  ORDER_PAYMENT_RECONCILE,
  QUEUE,
} from '#common/constants/index.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';
import { OrderPaymentReconciler } from '../services/order-payment-reconciler.service.js';

@Injectable()
export class OrderPaymentReconcileJob implements ScheduledJob {
  readonly name = JOB.ORDER_PAYMENT_RECONCILE;
  readonly queue = QUEUE.ORDERS;
  readonly everyMs = ORDER_PAYMENT_RECONCILE.INTERVAL_MS;

  constructor(private readonly reconciler: OrderPaymentReconciler) {}

  async run(): Promise<void> {
    await this.reconciler.reconcile();
  }
}
