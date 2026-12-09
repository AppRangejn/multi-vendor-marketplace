import { Injectable, Logger } from '@nestjs/common';
import {
  METRIC_LABEL,
  ORDER_PAYMENT_RECONCILE,
  ORDER_PAYMENT_RECONCILED,
  PAYMENT_STATUS,
} from '#common/constants/index.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { OrdersRepository } from '../repositories/orders.repository.js';
import { OrderPaymentService } from './order-payment.service.js';

export interface ReconcileResult {
  paid: number;
  failed: number;
}

@Injectable()
export class OrderPaymentReconciler {
  private readonly logger = new Logger(OrderPaymentReconciler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersRepository,
    private readonly payments: OrderPaymentService,
    private readonly metrics: MetricsService,
  ) {}

  async reconcile(now = new Date()): Promise<ReconcileResult> {
    const stuck = await this.orders.findAwaitingPaymentOutcome(
      new Date(now.getTime() - ORDER_PAYMENT_RECONCILE.GRACE_MS),
      ORDER_PAYMENT_RECONCILE.BATCH_SIZE,
    );
    const result: ReconcileResult = { paid: 0, failed: 0 };
    for (const order of stuck) {
      const captured = order.payment?.status === PAYMENT_STATUS.CAPTURED;
      try {
        await this.prisma.$transaction((tx) =>
          captured
            ? this.payments.markPaid(tx, order.id)
            : this.payments.markFailed(tx, order.id),
        );
      } catch (error) {
        this.logger.error(
          { err: error, orderId: order.id },
          'Could not reconcile the order with its payment',
        );
        continue;
      }
      const outcome = captured
        ? ORDER_PAYMENT_RECONCILED.PAID
        : ORDER_PAYMENT_RECONCILED.FAILED;
      this.metrics.ordersPaymentReconciled.inc({
        [METRIC_LABEL.RESULT]: outcome,
      });
      if (captured) result.paid++;
      else result.failed++;
    }
    if (result.paid > 0 || result.failed > 0) {
      this.logger.warn(
        result,
        'Orders reconciled with payments whose outcome event was lost',
      );
    }
    return result;
  }
}
