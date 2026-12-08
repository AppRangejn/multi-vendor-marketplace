import { ERROR_CODE } from '#common/constants/index.js';
import type { Product } from '#generated/prisma/client.js';
import type { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import type { CartRepository } from '#modules/cart/repositories/cart.repository.js';
import type { StockService } from '#modules/products/services/stock.service.js';
import { CheckoutService } from './checkout.service.js';
import type { OrderPlacementService } from './order-placement.service.js';

const product = (id: string, sellerId: string, price: number) =>
  ({ id, sellerId, price, title: `title-${id}`, stock: 10 }) as Product;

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
  const order = { id: 'order-1', totalAmount: 2_500, sellerOrders: [] };
  const placement = {
    place: vi.fn().mockResolvedValue(order),
    placed: vi.fn(),
  };
  const service = new CheckoutService(
    idempotency as unknown as IdempotencyService,
    carts as unknown as CartRepository,
    stock as unknown as StockService,
    placement as unknown as OrderPlacementService,
  );
  return { service, idempotency, carts, stock, placement, tx };
}

describe('CheckoutService', () => {
  it('reserves stock at current prices, places the order and clears the cart', async () => {
    const { service, stock, placement, carts, tx } = setup();

    await service.checkout('buyer', 'key-12345', { expectedTotal: 2_500 });

    expect(stock.reserve).toHaveBeenCalledWith(tx, [
      { productId: 'a', quantity: 2 },
      { productId: 'b', quantity: 1 },
    ]);
    expect(
      placement.place.mock.calls[0][2].map(
        (l: { product: Product; unitPrice: number; quantity: number }) => [
          l.product.id,
          l.unitPrice,
          l.quantity,
        ],
      ),
    ).toEqual([
      ['a', 1_000, 2],
      ['b', 500, 1],
    ]);
    expect(carts.removeItems).toHaveBeenCalledWith('buyer', undefined, tx);
    expect(placement.placed).toHaveBeenCalledTimes(1);
  });

  it('does not count replayed checkouts', async () => {
    const { service, idempotency, placement } = setup();
    idempotency.run.mockResolvedValue({
      value: { id: 'order-1' },
      replayed: true,
    });
    await service.checkout('buyer', 'key-12345', {});
    expect(placement.placed).not.toHaveBeenCalled();
  });

  it('rejects an empty cart', async () => {
    const { service } = setup([]);
    await expect(
      service.checkout('buyer', 'key-12345', {}),
    ).rejects.toMatchObject({
      code: ERROR_CODE.CART_EMPTY,
    });
  });

  it('rejects own products before touching stock', async () => {
    const { service, stock } = setup([
      { productId: 'a', quantity: 1, product: product('a', 'buyer', 100) },
    ]);
    await expect(
      service.checkout('buyer', 'key-12345', {}),
    ).rejects.toMatchObject({
      code: ERROR_CODE.CANNOT_BUY_OWN_PRODUCT,
    });
    expect(stock.reserve).not.toHaveBeenCalled();
  });

  it('fails with PRICE_CHANGED when the reviewed total differs', async () => {
    const { service, placement } = setup();
    await expect(
      service.checkout('buyer', 'key-12345', { expectedTotal: 2_000 }),
    ).rejects.toMatchObject({
      code: ERROR_CODE.PRICE_CHANGED,
      details: { expectedTotal: 2_000, actualTotal: 2_500 },
    });
    expect(placement.place).not.toHaveBeenCalled();
  });
});
