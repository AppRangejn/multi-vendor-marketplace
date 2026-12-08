import { ERROR_CODE } from '#common/constants/index.js';
import type { Product } from '#generated/prisma/client.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { CartRepository } from '#modules/cart/repositories/cart.repository.js';
import {
  calculateCommission,
  type CommissionService,
} from '#modules/payments-ledger/services/commission.service.js';
import type { PaymentsService } from '#modules/payments-ledger/services/payments.service.js';
import type { StockService } from '#modules/products/services/stock.service.js';
import type { OrdersRepository } from '../repositories/orders.repository.js';
import { CheckoutService, splitBySeller } from './checkout.service.js';

const product = (id: string, sellerId: string, price: number) =>
  ({ id, sellerId, price, title: `title-${id}`, stock: 10 }) as Product;

describe('splitBySeller', () => {
  it('creates one draft per seller with its own commission', () => {
    const drafts = splitBySeller(
      [
        { product: product('a', 's1', 1_000), quantity: 2 },
        { product: product('b', 's2', 3_333), quantity: 1 },
        { product: product('c', 's1', 250), quantity: 4 },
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

function setup(
  cartItems = [
    { productId: 'a', quantity: 2, product: product('a', 's1', 1_000) },
    { productId: 'b', quantity: 1, product: product('b', 's2', 500) },
  ],
) {
  const tx = {};
  const idempotency = {
    run: vi.fn(
      async (_req: unknown, work: (client: unknown) => Promise<unknown>) => ({
        value: await work(tx),
        replayed: false,
      }),
    ),
  };
  const carts = {
    lockCart: vi.fn(),
    findItems: vi.fn().mockResolvedValue(cartItems),
    removeItems: vi.fn(),
  };
  const stock = {
    reserve: vi.fn(
      (_tx: unknown, lines: { productId: string }[]) =>
        new Map(
          lines.map((l) => [
            l.productId,
            cartItems.find((i) => i.productId === l.productId)!.product,
          ]),
        ),
    ),
  };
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
              isAuctionWin: false,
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
  const service = new CheckoutService(
    idempotency as unknown as IdempotencyService,
    carts as unknown as CartRepository,
    stock as unknown as StockService,
    orders as unknown as OrdersRepository,
    commission as unknown as CommissionService,
    payments as unknown as PaymentsService,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
    metrics as unknown as MetricsService,
  );
  return {
    service,
    idempotency,
    carts,
    stock,
    orders,
    payments,
    outbox,
    cache,
    metrics,
  };
}

describe('CheckoutService', () => {
  it('reserves stock, splits per seller, clears the cart and emits order.placed', async () => {
    const { service, stock, orders, carts, payments, outbox, cache, metrics } =
      setup();

    const order = await service.checkout('buyer', 'key-12345', {});

    expect(stock.reserve).toHaveBeenCalledWith({}, [
      { productId: 'a', quantity: 2 },
      { productId: 'b', quantity: 1 },
    ]);
    expect(orders.create.mock.calls[0][0]).toMatchObject({
      customerId: 'buyer',
      totalAmount: 2_500,
      sellerOrders: {
        create: [
          { sellerId: 's1', subtotal: 2_000, commissionAmount: 200 },
          { sellerId: 's2', subtotal: 500, commissionAmount: 50 },
        ],
      },
    });
    expect(order.sellerOrders).toHaveLength(2);
    expect(payments.createPending).toHaveBeenCalledWith(
      {},
      { orderId: 'order-1', amount: 2_500, currency: 'UAH' },
    );
    expect(carts.removeItems).toHaveBeenCalledWith('buyer', undefined, {});
    expect(outbox.append).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        type: 'order.placed',
        payload: expect.objectContaining({ totalAmount: 2_500 }),
      }),
    );
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['a', 'b']);
    expect(metrics.ordersPlaced.inc).toHaveBeenCalledTimes(1);
  });

  it('does not count or invalidate replayed checkouts', async () => {
    const { service, idempotency, cache, metrics } = setup();
    idempotency.run.mockResolvedValue({
      value: { id: 'order-1', totalAmount: 1, sellerOrders: [] },
      replayed: true,
    });
    await service.checkout('buyer', 'key-12345', {});
    expect(metrics.ordersPlaced.inc).not.toHaveBeenCalled();
    expect(cache.invalidateProducts).not.toHaveBeenCalled();
  });

  it('rejects an empty cart', async () => {
    const { service } = setup([]);
    await expect(
      service.checkout('buyer', 'key-12345', {}),
    ).rejects.toMatchObject({ code: ERROR_CODE.CART_EMPTY });
  });

  it('rejects own products before touching stock', async () => {
    const { service, stock } = setup([
      { productId: 'a', quantity: 1, product: product('a', 'buyer', 100) },
    ]);
    await expect(
      service.checkout('buyer', 'key-12345', {}),
    ).rejects.toMatchObject({ code: ERROR_CODE.CANNOT_BUY_OWN_PRODUCT });
    expect(stock.reserve).not.toHaveBeenCalled();
  });

  it('fails with PRICE_CHANGED when the reviewed total differs', async () => {
    const { service, orders } = setup();
    await expect(
      service.checkout('buyer', 'key-12345', { expectedTotal: 2_000 }),
    ).rejects.toMatchObject({
      code: ERROR_CODE.PRICE_CHANGED,
      details: { expectedTotal: 2_000, actualTotal: 2_500 },
    });
    expect(orders.create).not.toHaveBeenCalled();
  });
});
