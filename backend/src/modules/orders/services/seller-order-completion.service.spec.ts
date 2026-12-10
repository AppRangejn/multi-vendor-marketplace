import type { ConfigService } from '@nestjs/config';
import { ERROR_CODE } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { OrdersRepository } from '../repositories/orders.repository.js';
import type { SellerOrdersRepository } from '../repositories/seller-orders.repository.js';
import { SellerOrderCompletionService } from './seller-order-completion.service.js';

const DAY = 86_400_000;
const now = new Date('2026-12-20T12:00:00Z');

const sellerOrder = (overrides: Record<string, unknown> = {}) => ({
  id: 'so-1',
  orderId: 'order-1',
  sellerId: 'seller-1',
  status: 'SHIPPED',
  version: 3,
  shippedAt: new Date(now.getTime() - 15 * DAY),
  order: { id: 'order-1', customerId: 'buyer-1', status: 'SHIPPED' },
  ...overrides,
});

function setup(current: ReturnType<typeof sellerOrder> | null = sellerOrder()) {
  const tx = { name: 'tx' };
  const prisma = {
    $transaction: vi.fn((work: (client: unknown) => unknown) => work(tx)),
  };
  const sellerOrders = {
    findById: vi.fn().mockResolvedValue(current),
    transitionIfCurrent: vi.fn(
      (row: object, data: object): Promise<object | null> =>
        Promise.resolve({ ...row, ...data, version: 4 }),
    ),
    statusesOf: vi.fn().mockResolvedValue(['COMPLETED']),
    findShippedBefore: vi.fn().mockResolvedValue([]),
  };
  const orders = { lock: vi.fn(), updateStatus: vi.fn() };
  const outbox = { append: vi.fn() };
  const config = { get: () => 14 } as unknown as ConfigService<Env, true>;
  const service = new SellerOrderCompletionService(
    prisma as unknown as PrismaService,
    sellerOrders as unknown as SellerOrdersRepository,
    orders as unknown as OrdersRepository,
    outbox as unknown as OutboxWriter,
    config,
  );
  return { service, sellerOrders, orders, outbox, tx };
}

describe('SellerOrderCompletionService', () => {
  it('lets the buyer confirm a shipped seller order', async () => {
    const { service, sellerOrders, orders, outbox, tx } = setup();
    await service.confirmReceipt('buyer-1', 'order-1', 'so-1');

    expect(orders.lock).toHaveBeenCalledWith('order-1', tx);
    expect(sellerOrders.transitionIfCurrent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'so-1', version: 3 }),
      { status: 'COMPLETED', completedAt: expect.any(Date) },
      tx,
    );
    expect(orders.updateStatus).toHaveBeenCalledWith(
      'order-1',
      'COMPLETED',
      false,
      tx,
    );
    expect(outbox.append.mock.calls[0][1]).toMatchObject({
      type: 'seller_order.status_changed',
      aggregateId: 'so-1',
      payload: {
        from: 'SHIPPED',
        to: 'COMPLETED',
        customerId: 'buyer-1',
        sellerId: 'seller-1',
        completedBy: 'customer',
      },
    });
  });

  it('hides seller orders of other buyers or other orders', async () => {
    const { service, sellerOrders } = setup();
    await expect(
      service.confirmReceipt('someone-else', 'order-1', 'so-1'),
    ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
    await expect(
      service.confirmReceipt('buyer-1', 'order-2', 'so-1'),
    ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
    expect(sellerOrders.transitionIfCurrent).not.toHaveBeenCalled();
  });

  it('refuses to complete a seller order that has not shipped', async () => {
    const { service } = setup(sellerOrder({ status: 'PROCESSING' }));
    await expect(
      service.confirmReceipt('buyer-1', 'order-1', 'so-1'),
    ).rejects.toMatchObject({ code: ERROR_CODE.INVALID_STATUS_TRANSITION });
  });

  it('reports a concurrent change as a conflict', async () => {
    const { service, sellerOrders, outbox } = setup();
    sellerOrders.transitionIfCurrent.mockResolvedValue(null);
    await expect(
      service.confirmReceipt('buyer-1', 'order-1', 'so-1'),
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('auto-completes orders shipped more than N days ago', async () => {
    const { service, sellerOrders, outbox } = setup();
    sellerOrders.findShippedBefore.mockResolvedValueOnce(['so-1']);

    await expect(service.completeOverdue(now)).resolves.toBe(1);

    expect(sellerOrders.findShippedBefore).toHaveBeenCalledWith(
      new Date(now.getTime() - 14 * DAY),
      100,
    );
    expect(outbox.append.mock.calls[0][1].payload.completedBy).toBe('auto');
  });

  it('skips an order that is no longer overdue or changed meanwhile', async () => {
    const recent = sellerOrder({ shippedAt: new Date(now.getTime() - DAY) });
    const { service, sellerOrders } = setup(recent);
    sellerOrders.findShippedBefore.mockResolvedValueOnce(['so-1']);
    await expect(service.completeOverdue(now)).resolves.toBe(0);
    expect(sellerOrders.transitionIfCurrent).not.toHaveBeenCalled();
  });

  it('stops instead of spinning on a batch that cannot be completed', async () => {
    const { service, sellerOrders } = setup();
    const full = Array.from({ length: 100 }, (_, i) => `so-${i}`);
    sellerOrders.findShippedBefore.mockResolvedValue(full);
    sellerOrders.transitionIfCurrent.mockResolvedValue(null);
    await expect(service.completeOverdue(now)).resolves.toBe(0);
    expect(sellerOrders.findShippedBefore).toHaveBeenCalledTimes(1);
  });

  it('keeps going through full batches', async () => {
    const { service, sellerOrders } = setup();
    const full = Array.from({ length: 100 }, (_, i) => `so-${i}`);
    sellerOrders.findShippedBefore
      .mockResolvedValueOnce(full)
      .mockResolvedValueOnce(['so-last']);
    await expect(service.completeOverdue(now)).resolves.toBe(101);
    expect(sellerOrders.findShippedBefore).toHaveBeenCalledTimes(2);
  });
});
