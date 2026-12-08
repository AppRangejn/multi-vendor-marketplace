import { ERROR_CODE } from '#common/constants/index.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { CartRepository } from '../repositories/cart.repository.js';
import { CartService } from './cart.service.js';

function setup(
  product: Record<string, unknown> | null = {
    id: 'p1',
    sellerId: 's1',
    type: 'FIXED_PRICE',
    stock: 5,
  },
  cart = { id: 'cart-1', sessionStartedAt: null as Date | null },
) {
  const tx = { product: { findFirst: vi.fn().mockResolvedValue(product) } };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const carts = {
    findItems: vi.fn().mockResolvedValue([]),
    lockCart: vi.fn().mockResolvedValue(cart),
    hasItem: vi.fn().mockResolvedValue(false),
    countItems: vi.fn().mockResolvedValue(0),
    upsertItem: vi.fn(),
    startSession: vi.fn(),
    removeItems: vi.fn(),
  };
  const outbox = { append: vi.fn() };
  const service = new CartService(
    prisma as unknown as PrismaService,
    carts as unknown as CartRepository,
    outbox as unknown as OutboxWriter,
  );
  return { service, carts, outbox };
}

describe('CartService.setItem', () => {
  it('adds the item and starts a cart session once', async () => {
    const { service, carts, outbox } = setup();
    await service.setItem('buyer', 'p1', 2);
    expect(carts.upsertItem).toHaveBeenCalledWith(
      'cart-1',
      'p1',
      2,
      expect.anything(),
    );
    expect(carts.startSession).toHaveBeenCalledWith(
      'cart-1',
      expect.anything(),
    );
    expect(outbox.append).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ type: 'cart.created', aggregateId: 'cart-1' }),
    );
  });

  it('does not emit cart.created for an ongoing session', async () => {
    const { service, outbox } = setup(undefined, {
      id: 'cart-1',
      sessionStartedAt: new Date(),
    });
    await service.setItem('buyer', 'p1', 1);
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('returns 404 for products that are not live', async () => {
    const { service } = setup(null);
    await expect(service.setItem('buyer', 'p1', 1)).rejects.toMatchObject({
      code: ERROR_CODE.NOT_FOUND,
    });
  });

  it.each([
    [{ type: 'AUCTION' }, ERROR_CODE.PRODUCT_TYPE_MISMATCH],
    [{ sellerId: 'buyer' }, ERROR_CODE.CANNOT_BUY_OWN_PRODUCT],
    [{ stock: 1 }, ERROR_CODE.OUT_OF_STOCK],
  ])('rejects %j with %s', async (overrides, code) => {
    const { service, carts } = setup({
      id: 'p1',
      sellerId: 's1',
      type: 'FIXED_PRICE',
      stock: 5,
      ...overrides,
    });
    await expect(service.setItem('buyer', 'p1', 2)).rejects.toMatchObject({
      code,
    });
    expect(carts.upsertItem).not.toHaveBeenCalled();
  });

  it('caps the number of distinct products', async () => {
    const { service, carts } = setup();
    carts.countItems.mockResolvedValue(50);
    await expect(service.setItem('buyer', 'p1', 1)).rejects.toMatchObject({
      code: ERROR_CODE.CART_LIMIT_EXCEEDED,
    });
  });

  it('lets an existing line change quantity at the cap', async () => {
    const { service, carts } = setup();
    carts.countItems.mockResolvedValue(50);
    carts.hasItem.mockResolvedValue(true);
    await service.setItem('buyer', 'p1', 3);
    expect(carts.upsertItem).toHaveBeenCalled();
  });
});
