import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { StockService } from '#modules/products/services/stock.service.js';
import type { OrdersRepository } from '../repositories/orders.repository.js';
import type { SellerOrdersRepository } from '../repositories/seller-orders.repository.js';
import { OrderPaymentService } from './order-payment.service.js';

const rows = [
  {
    id: 'so-1',
    version: 2,
    sellerId: 's1',
    subtotal: 3_000,
    commissionAmount: 300,
    order: { customerId: 'c1' },
    items: [
      {
        id: 'i1',
        productId: 'p1',
        quantity: 2,
        unitPrice: 1_000,
        isAuctionWin: false,
      },
      {
        id: 'i2',
        productId: 'p2',
        quantity: 1,
        unitPrice: 1_000,
        isAuctionWin: true,
      },
    ],
  },
];

function setup(moved = true) {
  const orders = {
    lock: vi.fn(),
    transitionIfStatus: vi.fn().mockResolvedValue(moved),
  };
  const sellerOrders = {
    transitionAllOfOrder: vi.fn(),
    findAllOfOrder: vi.fn().mockResolvedValue(rows),
  };
  const stock = { release: vi.fn() };
  const outbox = { append: vi.fn() };
  const service = new OrderPaymentService(
    orders as unknown as OrdersRepository,
    sellerOrders as unknown as SellerOrdersRepository,
    stock as unknown as StockService,
    outbox as unknown as OutboxWriter,
  );
  return { service, orders, sellerOrders, stock, outbox };
}

const tx = {} as never;

describe('OrderPaymentService', () => {
  it('releases seller orders and emits seller_order.created with the sale', async () => {
    const { service, orders, sellerOrders, outbox } = setup();
    await service.markPaid(tx, 'order-1');

    expect(orders.transitionIfStatus).toHaveBeenCalledWith(
      'order-1',
      'PENDING_PAYMENT',
      'NEW',
      tx,
    );
    expect(sellerOrders.transitionAllOfOrder).toHaveBeenCalledWith(
      'order-1',
      'PENDING_PAYMENT',
      { status: 'NEW' },
      tx,
    );
    const [event] = outbox.append.mock.calls[0][1];
    expect(event).toMatchObject({
      type: 'seller_order.created',
      aggregateId: 'so-1',
      payload: {
        sellerId: 's1',
        commissionAmount: 300,
        items: [
          { sellerOrderItemId: 'i1', amount: 2_000 },
          { sellerOrderItemId: 'i2', amount: 1_000 },
        ],
      },
    });
  });

  it('cancels and restocks fixed-price items when payment fails', async () => {
    const { service, sellerOrders, stock } = setup();
    await service.markFailed(tx, 'order-1');

    expect(sellerOrders.transitionAllOfOrder.mock.calls[0][2]).toMatchObject({
      status: 'CANCELLED',
      commissionAmount: 0,
    });
    expect(stock.release).toHaveBeenCalledWith(tx, [
      { productId: 'p1', quantity: 2 },
    ]);
  });

  it('asks the cart to take back the fixed-price items of a failed payment', async () => {
    const { service, outbox } = setup();
    await service.markFailed(tx, 'order-1');

    expect(outbox.append.mock.calls[0][1]).toMatchObject({
      type: 'order.payment_failed',
      aggregateType: 'order',
      aggregateId: 'order-1',
      payload: {
        orderId: 'order-1',
        customerId: 'c1',
        items: [{ productId: 'p1', quantity: 2 }],
      },
    });
  });

  it('emits nothing for the cart when every item was an auction win', async () => {
    const { service, sellerOrders, stock, outbox } = setup();
    sellerOrders.findAllOfOrder.mockResolvedValue([
      { ...rows[0], items: [rows[0].items[1]] },
    ]);
    await service.markFailed(tx, 'order-1');

    expect(stock.release).toHaveBeenCalledWith(tx, []);
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('ignores outcomes for orders that already left PENDING_PAYMENT', async () => {
    const { service, sellerOrders, stock, outbox } = setup(false);
    await service.markPaid(tx, 'order-1');
    await service.markFailed(tx, 'order-1');
    expect(sellerOrders.transitionAllOfOrder).not.toHaveBeenCalled();
    expect(stock.release).not.toHaveBeenCalled();
    expect(outbox.append).not.toHaveBeenCalled();
  });
});
