import { ERROR_CODE } from '#common/constants/index.js';
import type { Product } from '#generated/prisma/client.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { ProductEvents } from './product-events.js';
import { StockService } from './stock.service.js';

const product = (id: string, stock: number, overrides: Partial<Product> = {}) =>
  ({
    id,
    sellerId: 's1',
    categoryId: 'c1',
    type: 'FIXED_PRICE',
    status: 'ACTIVE',
    title: id,
    price: 100,
    stock,
    version: 2,
    deletedAt: null,
    ...overrides,
  }) as Product;

function setup(stocks: Record<string, Product>) {
  const updateManyAndReturn = vi.fn(
    ({
      where,
      data,
    }: {
      where: { id: string; status?: string; stock?: { gte: number } };
      data: { stock: { decrement?: number; increment?: number } };
    }) => {
      const current = stocks[where.id];
      if (!current) return Promise.resolve([]);
      const sellable =
        current.status === where.status && current.deletedAt === null;
      if (where.status && !sellable) return Promise.resolve([]);
      if (where.stock && current.stock < where.stock.gte) {
        return Promise.resolve([]);
      }
      const delta = data.stock.increment ?? -(data.stock.decrement ?? 0);
      return Promise.resolve([{ ...current, stock: current.stock + delta }]);
    },
  );
  const tx = {
    product: {
      updateManyAndReturn,
      findMany: vi.fn(() => Promise.resolve(Object.values(stocks))),
    },
  };
  const events = { stockChanged: vi.fn() };
  const service = new StockService(events as unknown as ProductEvents);
  return {
    service,
    events,
    updateManyAndReturn,
    tx: tx as unknown as PrismaTransactionClient,
  };
}

describe('StockService', () => {
  it('decrements every line in product id order and emits stock events', async () => {
    const { service, tx, updateManyAndReturn, events } = setup({
      b: product('b', 5),
      a: product('a', 2),
    });

    const reserved = await service.reserve(tx, [
      { productId: 'b', quantity: 3 },
      { productId: 'a', quantity: 2 },
    ]);

    expect(
      updateManyAndReturn.mock.calls.map(([args]) => args.where.id),
    ).toEqual(['a', 'b']);
    expect(updateManyAndReturn.mock.calls[0][0].where).toMatchObject({
      status: 'ACTIVE',
      deletedAt: null,
      type: 'FIXED_PRICE',
      stock: { gte: 2 },
    });
    expect(reserved.get('a')?.stock).toBe(0);
    expect(reserved.get('b')?.stock).toBe(2);
    expect(events.stockChanged).toHaveBeenCalledWith(tx, [
      expect.objectContaining({ previousStock: 5 }),
      expect.objectContaining({ previousStock: 2 }),
    ]);
  });

  it('reports every shortage and emits nothing', async () => {
    const { service, tx, events } = setup({
      a: product('a', 1),
      b: product('b', 9, { status: 'ARCHIVED' }),
      c: product('c', 9),
    });

    const error = await service
      .reserve(tx, [
        { productId: 'a', quantity: 2 },
        { productId: 'c', quantity: 1 },
      ])
      .catch((e: unknown) => e);

    expect(error).toMatchObject({
      code: ERROR_CODE.OUT_OF_STOCK,
      details: {
        items: [
          {
            productId: 'a',
            requested: 2,
            available: 1,
            reason: 'INSUFFICIENT_STOCK',
          },
        ],
      },
    });
    expect(events.stockChanged).not.toHaveBeenCalled();
  });

  it('classifies products that stopped being sellable as unavailable', async () => {
    const { service, tx } = setup({
      b: product('b', 9, { deletedAt: new Date(), status: 'ARCHIVED' }),
    });
    await expect(
      service.reserve(tx, [{ productId: 'b', quantity: 1 }]),
    ).rejects.toMatchObject({
      code: ERROR_CODE.PRODUCT_UNAVAILABLE,
      details: { items: [expect.objectContaining({ available: 0 })] },
    });
  });

  it('returns stock on release and skips empty lines', async () => {
    const { service, tx, updateManyAndReturn, events } = setup({
      a: product('a', 0),
      b: product('b', 1),
    });

    const ids = await service.release(tx, [
      { productId: 'b', quantity: 2 },
      { productId: 'a', quantity: 0 },
    ]);

    expect(ids).toEqual(['b']);
    expect(updateManyAndReturn).toHaveBeenCalledTimes(1);
    expect(events.stockChanged).toHaveBeenCalledWith(tx, [
      expect.objectContaining({ previousStock: 1 }),
    ]);
  });
});
