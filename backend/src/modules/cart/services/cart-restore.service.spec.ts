import { CHECKOUT_LIMITS } from '#common/constants/index.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { CartRepository } from '../repositories/cart.repository.js';
import { CartRestoreService } from './cart-restore.service.js';

function setup({
  purchasable = ['p1', 'p2'],
  existing = [] as { productId: string; quantity: number }[],
  sessionStartedAt = null as Date | null,
} = {}) {
  const carts = {
    lockCart: vi.fn().mockResolvedValue({ id: 'cart-1', sessionStartedAt }),
    upsertItem: vi.fn(),
    startSession: vi.fn(),
  };
  const outbox = { append: vi.fn() };
  const productFind = vi
    .fn()
    .mockResolvedValue(purchasable.map((id) => ({ id })));
  const tx = {
    product: { findMany: productFind },
    cartItem: { findMany: vi.fn().mockResolvedValue(existing) },
  } as unknown as PrismaTransactionClient;
  const service = new CartRestoreService(
    carts as unknown as CartRepository,
    outbox as unknown as OutboxWriter,
  );
  return { service, carts, outbox, tx, productFind };
}

const order = (items: { productId: string; quantity: number }[]) => ({
  orderId: 'order-1',
  customerId: 'buyer',
  items,
});

describe('CartRestoreService', () => {
  it('puts the items of a failed order back into the cart', async () => {
    const { service, carts, outbox, tx, productFind } = setup();
    const restored = await service.restore(
      tx,
      order([
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 1 },
        { productId: 'p1', quantity: 1 },
      ]),
    );

    expect(restored).toEqual(['p1', 'p2']);
    expect(productFind.mock.calls[0][0]).toMatchObject({
      where: {
        id: { in: ['p1', 'p2'] },
        type: 'FIXED_PRICE',
        status: 'ACTIVE',
        deletedAt: null,
        sellerId: { not: 'buyer' },
      },
    });
    expect(carts.lockCart).toHaveBeenCalledWith('buyer', tx);
    expect(carts.upsertItem.mock.calls).toEqual([
      ['cart-1', 'p1', 3, tx],
      ['cart-1', 'p2', 1, tx],
    ]);
    expect(carts.startSession).toHaveBeenCalledWith('cart-1', tx);
    expect(outbox.append).toHaveBeenCalledWith(tx, {
      type: 'cart.restored',
      aggregateType: 'cart',
      aggregateId: 'cart-1',
      payload: {
        cartId: 'cart-1',
        userId: 'buyer',
        orderId: 'order-1',
        productIds: ['p1', 'p2'],
      },
    });
  });

  it('keeps the larger quantity instead of doubling what is already in the cart', async () => {
    const { service, carts, tx } = setup({
      existing: [
        { productId: 'p1', quantity: 5 },
        { productId: 'p2', quantity: 1 },
      ],
      sessionStartedAt: new Date(),
    });
    await service.restore(
      tx,
      order([
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 4 },
      ]),
    );

    expect(carts.upsertItem.mock.calls).toEqual([['cart-1', 'p2', 4, tx]]);
    expect(carts.startSession).not.toHaveBeenCalled();
  });

  it('skips products that can no longer be bought', async () => {
    const { service, carts, outbox, tx } = setup({ purchasable: ['p2'] });
    const restored = await service.restore(
      tx,
      order([
        { productId: 'p1', quantity: 1 },
        { productId: 'p2', quantity: 1 },
      ]),
    );

    expect(restored).toEqual(['p2']);
    expect(carts.upsertItem.mock.calls).toEqual([['cart-1', 'p2', 1, tx]]);
    expect(outbox.append.mock.calls[0][1]).toMatchObject({
      payload: { productIds: ['p2'] },
    });
  });

  it('caps the quantity at the per-item limit', async () => {
    const { service, carts, tx } = setup({ purchasable: ['p1'] });
    await service.restore(
      tx,
      order([
        {
          productId: 'p1',
          quantity: CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM + 5,
        },
      ]),
    );

    expect(carts.upsertItem).toHaveBeenCalledWith(
      'cart-1',
      'p1',
      CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM,
      tx,
    );
  });

  it('does not add new lines to a full cart but still tops up existing ones', async () => {
    const existing = Array.from(
      { length: CHECKOUT_LIMITS.MAX_CART_ITEMS },
      (_, index) => ({
        productId: index === 0 ? 'p1' : `x${index}`,
        quantity: 1,
      }),
    );
    const { service, carts, tx } = setup({ existing });
    const restored = await service.restore(
      tx,
      order([
        { productId: 'p1', quantity: 3 },
        { productId: 'p2', quantity: 1 },
      ]),
    );

    expect(restored).toEqual(['p1']);
    expect(carts.upsertItem.mock.calls).toEqual([['cart-1', 'p1', 3, tx]]);
  });

  it('does nothing when no item can be restored', async () => {
    const { service, carts, outbox, tx } = setup({ purchasable: [] });
    expect(
      await service.restore(tx, order([{ productId: 'p1', quantity: 1 }])),
    ).toEqual([]);
    expect(carts.upsertItem).not.toHaveBeenCalled();
    expect(carts.startSession).not.toHaveBeenCalled();
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('ignores an empty order without touching the cart', async () => {
    const { service, carts, tx } = setup();
    expect(await service.restore(tx, order([]))).toEqual([]);
    expect(carts.lockCart).not.toHaveBeenCalled();
  });
});
