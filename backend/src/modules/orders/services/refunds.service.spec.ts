import { ERROR_CODE } from '#common/constants/index.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import {
  calculateCommission,
  type CommissionService,
} from '#modules/payments-ledger/services/commission.service.js';
import type { LedgerService } from '#modules/payments-ledger/services/ledger.service.js';
import type { StockService } from '#modules/products/services/stock.service.js';
import type { RefundItemsDto } from '../dto/order-input.dto.js';
import type { OrdersRepository } from '../repositories/orders.repository.js';
import type {
  SellerOrdersRepository,
  SellerOrderWithDetails,
} from '../repositories/seller-orders.repository.js';
import { RefundsService } from './refunds.service.js';

const sellerOrder = (
  overrides: Partial<SellerOrderWithDetails> = {},
): SellerOrderWithDetails =>
  ({
    id: 'so-1',
    orderId: 'order-1',
    sellerId: 's1',
    status: 'SHIPPED',
    subtotal: 5_000,
    refundedAmount: 0,
    commissionBps: 1_000,
    commissionAmount: 500,
    version: 3,
    order: { id: 'order-1', customerId: 'c1', status: 'SHIPPED' },
    items: [
      {
        id: 'i1',
        productId: 'p1',
        unitPrice: 1_000,
        quantity: 3,
        refundedQuantity: 0,
        isAuctionWin: false,
      },
      {
        id: 'i2',
        productId: 'p2',
        unitPrice: 2_000,
        quantity: 1,
        refundedQuantity: 0,
        isAuctionWin: false,
      },
    ],
    ...overrides,
  }) as SellerOrderWithDetails;

function setup(current = sellerOrder()) {
  const tx = {};
  const idempotency = {
    run: vi.fn(
      async (_req: unknown, work: (client: unknown) => Promise<unknown>) => ({
        value: await work(tx),
        replayed: false,
      }),
    ),
  };
  const sellerOrders = {
    findOwned: vi.fn().mockResolvedValue(current),
    refundItem: vi.fn().mockResolvedValue(true),
    applyRefundTotals: vi.fn(),
    transitionIfCurrent: vi.fn((row: SellerOrderWithDetails, data: object) =>
      Promise.resolve({ ...row, ...data, version: row.version + 1 }),
    ),
    reload: vi.fn().mockResolvedValue(current),
    statusesOf: vi.fn().mockResolvedValue(['SHIPPED']),
  };
  const orders = { lock: vi.fn(), addRefunded: vi.fn(), updateStatus: vi.fn() };
  const stock = { release: vi.fn().mockResolvedValue(['p1']) };
  const ledger = { recordRefund: vi.fn() };
  const commission = {
    calculate: (amount: number, bps: number) =>
      calculateCommission(amount, bps),
  };
  const outbox = { append: vi.fn() };
  const cache = { invalidateProducts: vi.fn() };
  const service = new RefundsService(
    idempotency as unknown as IdempotencyService,
    sellerOrders as unknown as SellerOrdersRepository,
    orders as unknown as OrdersRepository,
    stock as unknown as StockService,
    ledger as unknown as LedgerService,
    commission as unknown as CommissionService,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
  );
  return { service, sellerOrders, orders, stock, ledger, outbox, cache };
}

const dto = (
  items: RefundItemsDto['items'],
  restock?: boolean,
): RefundItemsDto => ({ items, reason: 'Returned', restock });

const eventTypes = (outbox: { append: ReturnType<typeof vi.fn> }) =>
  outbox.append.mock.calls.map(([, event]) => (event as { type: string }).type);

describe('RefundsService.refundItems', () => {
  it('refunds part of an item and recalculates the commission', async () => {
    const { service, sellerOrders, orders, ledger, stock, outbox } = setup();

    await service.refundItems(
      's1',
      'so-1',
      dto([{ itemId: 'i1', quantity: 2 }]),
      'key-12345',
    );

    expect(sellerOrders.refundItem).toHaveBeenCalledWith('i1', 2, {});
    expect(sellerOrders.applyRefundTotals).toHaveBeenCalledWith(
      'so-1',
      2_000,
      300,
      {},
    );
    expect(orders.addRefunded).toHaveBeenCalledWith('order-1', 2_000, {});
    expect(ledger.recordRefund).toHaveBeenCalledWith(
      {},
      {
        sellerId: 's1',
        sellerOrderId: 'so-1',
        items: [{ sellerOrderItemId: 'i1', amount: 2_000 }],
        commissionReversal: 200,
      },
    );
    expect(sellerOrders.transitionIfCurrent.mock.calls[0][1]).toEqual({});
    expect(stock.release).not.toHaveBeenCalled();
    expect(eventTypes(outbox)).toEqual(['seller_order.refunded']);
  });

  it('moves a fully refunded seller order to REFUNDED', async () => {
    const { service, sellerOrders, outbox } = setup(
      sellerOrder({
        refundedAmount: 3_000,
        commissionAmount: 200,
        items: [
          {
            id: 'i1',
            productId: 'p1',
            unitPrice: 1_000,
            quantity: 3,
            refundedQuantity: 3,
            isAuctionWin: false,
          },
          {
            id: 'i2',
            productId: 'p2',
            unitPrice: 2_000,
            quantity: 1,
            refundedQuantity: 0,
            isAuctionWin: false,
          },
        ] as SellerOrderWithDetails['items'],
      }),
    );

    await service.refundItems(
      's1',
      'so-1',
      dto([{ itemId: 'i2', quantity: 1 }], true),
      'key-12345',
    );

    expect(sellerOrders.applyRefundTotals).toHaveBeenCalledWith(
      'so-1',
      5_000,
      0,
      {},
    );
    expect(sellerOrders.transitionIfCurrent.mock.calls[0][1]).toEqual({
      status: 'REFUNDED',
    });
    expect(eventTypes(outbox)).toEqual([
      'seller_order.refunded',
      'seller_order.status_changed',
    ]);
  });

  it('restocks automatically before shipping', async () => {
    const { service, stock, cache } = setup(
      sellerOrder({ status: 'PROCESSING' }),
    );
    await service.refundItems(
      's1',
      'so-1',
      dto([{ itemId: 'i1', quantity: 1 }]),
      'key-12345',
    );
    expect(stock.release).toHaveBeenCalledWith({}, [
      { productId: 'p1', quantity: 1 },
    ]);
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['p1']);
  });

  it('rejects refunding more than is left', async () => {
    const { service, ledger } = setup();
    await expect(
      service.refundItems(
        's1',
        'so-1',
        dto([{ itemId: 'i2', quantity: 2 }]),
        'key-12345',
      ),
    ).rejects.toMatchObject({
      code: ERROR_CODE.REFUND_EXCEEDS_QUANTITY,
      details: { refundable: 1 },
    });
    expect(ledger.recordRefund).not.toHaveBeenCalled();
  });

  it('rejects unknown items and non-refundable statuses', async () => {
    await expect(
      setup().service.refundItems(
        's1',
        'so-1',
        dto([{ itemId: 'nope', quantity: 1 }]),
        'key-12345',
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
    await expect(
      setup(sellerOrder({ status: 'CANCELLED' })).service.refundItems(
        's1',
        'so-1',
        dto([{ itemId: 'i1', quantity: 1 }]),
        'key-12345',
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.INVALID_STATUS_TRANSITION });
  });

  it.each([
    ['restocks', 'SHIPPED', true, true],
    ['does not restock', 'SHIPPED', undefined, false],
    ['always restocks before shipping', 'NEW', undefined, true],
  ] as const)(
    'tells consumers whether the refund %s the items',
    async (_case, status, restock, restocked) => {
      const { service, outbox } = setup(
        sellerOrder({
          status,
          items: [
            {
              id: 'i9',
              productId: 'lot',
              unitPrice: 5_000,
              quantity: 1,
              refundedQuantity: 0,
              isAuctionWin: true,
            },
          ] as SellerOrderWithDetails['items'],
        }),
      );
      await service.refundItems(
        's1',
        'so-1',
        dto([{ itemId: 'i9', quantity: 1 }], restock),
        'key-12345',
      );
      const refunded = outbox.append.mock.calls
        .map(([, event]) => event as { type: string; payload: object })
        .find((event) => event.type === 'seller_order.refunded');
      expect(refunded?.payload).toMatchObject({
        restocked,
        items: [{ itemId: 'i9', productId: 'lot', isAuctionWin: true }],
      });
    },
  );
});
