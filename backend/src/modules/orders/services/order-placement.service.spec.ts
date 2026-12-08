import { ERROR_CODE } from '#common/constants/index.js';
import type { Product } from '#generated/prisma/client.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import {
  calculateCommission,
  type CommissionService,
} from '#modules/payments-ledger/services/commission.service.js';
import type { PaymentsService } from '#modules/payments-ledger/services/payments.service.js';
import type { OrdersRepository } from '../repositories/orders.repository.js';
import {
  OrderPlacementService,
  splitBySeller,
} from './order-placement.service.js';

const product = (id: string, sellerId: string) =>
  ({ id, sellerId, title: `title-${id}` }) as Product;

describe('splitBySeller', () => {
  it('creates one draft per seller with its own commission', () => {
    const drafts = splitBySeller(
      [
        { product: product('a', 's1'), quantity: 2, unitPrice: 1_000 },
        { product: product('b', 's2'), quantity: 1, unitPrice: 3_333 },
        { product: product('c', 's1'), quantity: 4, unitPrice: 250 },
      ],
      (subtotal) => calculateCommission(subtotal, 1_000),
      1_000,
    );
    expect(
      drafts.map((d) => [d.sellerId, d.subtotal, d.commissionAmount]),
    ).toEqual([
      ['s1', 3_000, 300],
      ['s2', 3_333, 333],
    ]);
    expect(drafts[0].lines.map((l) => l.product.id)).toEqual(['a', 'c']);
  });
});

function setup() {
  const orders = {
    create: vi.fn((data: Record<string, any>) =>
      Promise.resolve({
        id: 'order-1',
        version: 1,
        status: 'PENDING_PAYMENT',
        totalAmount: data.totalAmount,
        refundedAmount: 0,
        currency: 'UAH',
        hasCancellations: false,
        createdAt: new Date(0),
        updatedAt: new Date(0),
        sellerOrders: data.sellerOrders.create.map(
          (so: Record<string, any>, index: number) => ({
            ...so,
            id: `so-${index}`,
            status: 'PENDING_PAYMENT',
            refundedAmount: 0,
            seller: { userId: so.sellerId, storeName: so.sellerId },
            items: so.items.create.map((item: object, i: number) => ({
              ...item,
              id: `item-${index}-${i}`,
              refundedQuantity: 0,
            })),
          }),
        ),
      }),
    ),
  };
  const commission = {
    rateBps: 1_000,
    calculate: (amount: number) => calculateCommission(amount, 1_000),
  };
  const payments = { createPending: vi.fn() };
  const outbox = { append: vi.fn() };
  const cache = { invalidateProducts: vi.fn() };
  const metrics = { ordersPlaced: { inc: vi.fn() } };
  const service = new OrderPlacementService(
    orders as unknown as OrdersRepository,
    commission as unknown as CommissionService,
    payments as unknown as PaymentsService,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
    metrics as unknown as MetricsService,
  );
  return { service, orders, payments, outbox, cache, metrics };
}

const tx = {} as never;

describe('OrderPlacementService', () => {
  it('creates the order, its seller orders, a pending payment and order.placed', async () => {
    const { service, orders, payments, outbox } = setup();

    const order = await service.place(tx, 'buyer', [
      { product: product('a', 's1'), quantity: 2, unitPrice: 1_000 },
      {
        product: product('b', 's2'),
        quantity: 1,
        unitPrice: 500,
        isAuctionWin: true,
      },
    ]);

    expect(orders.create.mock.calls[0][0]).toMatchObject({
      customerId: 'buyer',
      totalAmount: 2_500,
      sellerOrders: {
        create: [
          {
            sellerId: 's1',
            subtotal: 2_000,
            commissionAmount: 200,
            items: {
              create: [
                { productId: 'a', unitPrice: 1_000, isAuctionWin: false },
              ],
            },
          },
          {
            sellerId: 's2',
            subtotal: 500,
            commissionAmount: 50,
            items: { create: [{ productId: 'b', isAuctionWin: true }] },
          },
        ],
      },
    });
    expect(order.sellerOrders).toHaveLength(2);
    expect(payments.createPending).toHaveBeenCalledWith(tx, {
      orderId: 'order-1',
      amount: 2_500,
      currency: 'UAH',
    });
    expect(outbox.append).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        type: 'order.placed',
        payload: expect.objectContaining({ totalAmount: 2_500 }),
      }),
    );
  });

  it('rejects totals that do not fit the money columns', async () => {
    const { service, orders } = setup();
    await expect(
      service.place(tx, 'buyer', [
        {
          product: product('a', 's1'),
          quantity: 100,
          unitPrice: 2_000_000_000,
        },
      ]),
    ).rejects.toMatchObject({ code: ERROR_CODE.CART_LIMIT_EXCEEDED });
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('counts the order and invalidates product caches once placed', async () => {
    const { service, cache, metrics } = setup();
    const order = await service.place(tx, 'buyer', [
      { product: product('a', 's1'), quantity: 1, unitPrice: 100 },
    ]);
    await service.placed(order, 'buyer');
    expect(metrics.ordersPlaced.inc).toHaveBeenCalledTimes(1);
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['a']);
  });
});
