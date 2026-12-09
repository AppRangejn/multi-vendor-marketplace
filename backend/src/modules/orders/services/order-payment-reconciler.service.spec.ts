import {
  ORDER_PAYMENT_RECONCILE,
  PAYMENT_STATUS,
} from '#common/constants/index.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { OrdersRepository } from '../repositories/orders.repository.js';
import { OrderPaymentReconciler } from './order-payment-reconciler.service.js';
import type { OrderPaymentService } from './order-payment.service.js';

const tx = { tx: true };

function setup(stuck: { id: string; payment: { status: string } | null }[]) {
  const prisma = {
    $transaction: vi.fn((work: (client: unknown) => Promise<unknown>) =>
      work(tx),
    ),
  };
  const orders = {
    findAwaitingPaymentOutcome: vi.fn().mockResolvedValue(stuck),
  };
  const payments = { markPaid: vi.fn(), markFailed: vi.fn() };
  const metrics = { ordersPaymentReconciled: { inc: vi.fn() } };
  const reconciler = new OrderPaymentReconciler(
    prisma as unknown as PrismaService,
    orders as unknown as OrdersRepository,
    payments as unknown as OrderPaymentService,
    metrics as unknown as MetricsService,
  );
  return { reconciler, orders, payments, metrics };
}

describe('OrderPaymentReconciler', () => {
  it('only looks at payments settled longer ago than the grace period', async () => {
    const { reconciler, orders } = setup([]);
    const now = new Date('2026-12-09T12:00:00Z');

    await reconciler.reconcile(now);

    expect(orders.findAwaitingPaymentOutcome).toHaveBeenCalledWith(
      new Date(now.getTime() - ORDER_PAYMENT_RECONCILE.GRACE_MS),
      ORDER_PAYMENT_RECONCILE.BATCH_SIZE,
    );
  });

  it('applies the payment outcome the order never received', async () => {
    const { reconciler, payments, metrics } = setup([
      { id: 'paid-order', payment: { status: PAYMENT_STATUS.CAPTURED } },
      { id: 'failed-order', payment: { status: PAYMENT_STATUS.FAILED } },
    ]);

    expect(await reconciler.reconcile()).toEqual({ paid: 1, failed: 1 });
    expect(payments.markPaid).toHaveBeenCalledWith(tx, 'paid-order');
    expect(payments.markFailed).toHaveBeenCalledWith(tx, 'failed-order');
    expect(metrics.ordersPaymentReconciled.inc).toHaveBeenCalledTimes(2);
  });

  it('keeps reconciling other orders when one of them fails', async () => {
    const { reconciler, payments } = setup([
      { id: 'broken', payment: { status: PAYMENT_STATUS.CAPTURED } },
      { id: 'healthy', payment: { status: PAYMENT_STATUS.CAPTURED } },
    ]);
    payments.markPaid.mockRejectedValueOnce(new Error('deadlock'));

    expect(await reconciler.reconcile()).toEqual({ paid: 1, failed: 0 });
    expect(payments.markPaid).toHaveBeenLastCalledWith(tx, 'healthy');
  });
});
