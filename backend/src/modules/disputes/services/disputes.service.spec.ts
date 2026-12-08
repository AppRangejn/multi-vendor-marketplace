import {
  DISPUTE_RESOLUTION,
  DISPUTE_RULES,
  ERROR_CODE,
  REFUND_KIND,
} from '#common/constants/index.js';
import { Prisma } from '#generated/prisma/client.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { OrdersRepository } from '#modules/orders/repositories/orders.repository.js';
import type { SellerOrdersRepository } from '#modules/orders/repositories/seller-orders.repository.js';
import type { RefundsService } from '#modules/orders/services/refunds.service.js';
import type { DisputesRepository } from '../repositories/disputes.repository.js';
import { DisputesService } from './disputes.service.js';

const item = {
  id: 'item-1',
  productId: 'p-1',
  unitPrice: 1_000,
  quantity: 2,
  refundedQuantity: 0,
  isAuctionWin: false,
};

const sellerOrder = (overrides: Record<string, unknown> = {}) => ({
  id: 'so-1',
  orderId: 'o-1',
  sellerId: 'seller',
  status: 'COMPLETED',
  shippedAt: new Date(Date.now() - 3 * 86_400_000),
  completedAt: new Date(Date.now() - 86_400_000),
  items: [item],
  order: { id: 'o-1', customerId: 'buyer', status: 'COMPLETED' },
  ...overrides,
});

const dispute = (overrides: Record<string, unknown> = {}) => ({
  id: 'd-1',
  sellerOrderId: 'so-1',
  openedById: 'buyer',
  status: 'OPEN',
  reason: 'Broken',
  resolution: null,
  refundAmount: null,
  resolutionNote: null,
  resolvedById: null,
  resolvedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  sellerOrder: { orderId: 'o-1', sellerId: 'seller' },
  ...overrides,
});

function setup() {
  const tx = {};
  const prisma = {
    $transaction: vi.fn((work: (client: unknown) => unknown) => work(tx)),
  };
  const disputes = {
    lockSellerPayouts: vi.fn().mockResolvedValue(undefined),
    isPaidOut: vi.fn().mockResolvedValue(false),
    create: vi.fn().mockResolvedValue(dispute()),
    lock: vi.fn().mockResolvedValue(true),
    findOne: vi.fn().mockResolvedValue(dispute()),
    transition: vi.fn(
      (_id: string, _from: unknown, data: Record<string, unknown>) =>
        Promise.resolve(dispute(data)),
    ),
    list: vi.fn(),
  };
  const sellerOrders = { findById: vi.fn().mockResolvedValue(sellerOrder()) };
  const orders = { lock: vi.fn().mockResolvedValue(undefined) };
  const refunds = {
    refundLocked: vi
      .fn()
      .mockResolvedValue({ amount: 2_000, restockedProductIds: ['p-1'] }),
    linesFor: vi.fn((_so: unknown, requested: { quantity: number }[]) =>
      requested.map((line) => ({ item, quantity: line.quantity })),
    ),
  };
  const outbox = { append: vi.fn().mockResolvedValue(undefined) };
  const cache = { invalidateProducts: vi.fn().mockResolvedValue(undefined) };
  const service = new DisputesService(
    prisma as unknown as PrismaService,
    disputes as unknown as DisputesRepository,
    sellerOrders as unknown as SellerOrdersRepository,
    orders as unknown as OrdersRepository,
    refunds as unknown as RefundsService,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
  );
  return { service, disputes, sellerOrders, refunds, outbox, cache, orders };
}

const open = { sellerOrderId: 'so-1', reason: 'Broken on arrival' };

describe('DisputesService.open', () => {
  it('opens a dispute under the seller payout lock and emits an event', async () => {
    const { service, disputes, outbox } = setup();
    const result = await service.open('buyer', open);
    expect(disputes.lockSellerPayouts).toHaveBeenCalledWith(
      'seller',
      expect.anything(),
    );
    expect(result).toMatchObject({
      id: 'd-1',
      orderId: 'o-1',
      sellerId: 'seller',
      customerId: 'buyer',
    });
    expect(outbox.append).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        type: 'dispute.opened',
        payload: expect.objectContaining({ sellerId: 'seller' }),
      }),
    );
  });

  it('hides seller orders of other customers', async () => {
    const { service } = setup();
    await expect(service.open('stranger', open)).rejects.toMatchObject({
      code: ERROR_CODE.NOT_FOUND,
    });
  });

  it.each([
    ['not yet shipped', sellerOrder({ status: 'PROCESSING', shippedAt: null })],
    [
      'past the window',
      sellerOrder({
        completedAt: new Date(
          Date.now() - DISPUTE_RULES.OPEN_WINDOW_MS - 60_000,
        ),
      }),
    ],
  ])('rejects a seller order that is %s', async (_label, row) => {
    const { service, sellerOrders } = setup();
    sellerOrders.findById.mockResolvedValue(row);
    await expect(service.open('buyer', open)).rejects.toMatchObject({
      code: ERROR_CODE.DISPUTE_NOT_ALLOWED,
    });
  });

  it('rejects a seller order that was already paid out', async () => {
    const { service, disputes } = setup();
    disputes.isPaidOut.mockResolvedValue(true);
    await expect(service.open('buyer', open)).rejects.toMatchObject({
      code: ERROR_CODE.DISPUTE_NOT_ALLOWED,
    });
  });

  it('maps the active-dispute unique index to DISPUTE_ALREADY_OPEN', async () => {
    const { service, disputes } = setup();
    disputes.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.open('buyer', open)).rejects.toMatchObject({
      code: ERROR_CODE.DISPUTE_ALREADY_OPEN,
    });
  });
});

describe('DisputesService.resolve', () => {
  it('refunds the remainder for FULL_REFUND inside the same transaction', async () => {
    const { service, refunds, disputes, cache, orders } = setup();
    const result = await service.resolve('admin', 'd-1', {
      resolution: DISPUTE_RESOLUTION.FULL_REFUND,
      note: 'Seller agreed',
    });
    expect(orders.lock).toHaveBeenCalledWith('o-1', expect.anything());
    expect(refunds.refundLocked).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ id: 'so-1' }),
      [{ item, quantity: 2 }],
      {
        kind: REFUND_KIND.DISPUTE,
        reason: 'Seller agreed',
        restock: undefined,
      },
    );
    expect(disputes.transition).toHaveBeenLastCalledWith(
      'd-1',
      ['OPEN', 'UNDER_REVIEW'],
      expect.objectContaining({
        status: 'RESOLVED',
        refundAmount: 2_000,
        resolvedById: 'admin',
      }),
      expect.anything(),
    );
    expect(result).toMatchObject({ status: 'RESOLVED', refundAmount: 2_000 });
    expect(cache.invalidateProducts).toHaveBeenCalledWith(['p-1']);
  });

  it('refunds only the requested lines for PARTIAL_REFUND', async () => {
    const { service, refunds } = setup();
    await service.resolve('admin', 'd-1', {
      resolution: DISPUTE_RESOLUTION.PARTIAL_REFUND,
      note: 'One cup broken',
      items: [{ itemId: 'item-1', quantity: 1 }],
    });
    expect(refunds.refundLocked.mock.calls[0][2]).toEqual([
      { item, quantity: 1 },
    ]);
  });

  it('closes a REJECTED dispute without moving money', async () => {
    const { service, refunds } = setup();
    const result = await service.resolve('admin', 'd-1', {
      resolution: DISPUTE_RESOLUTION.REJECTED,
      note: 'No evidence',
    });
    expect(refunds.refundLocked).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      resolution: 'REJECTED',
      refundAmount: null,
    });
  });

  it('refuses to resolve twice', async () => {
    const { service, disputes } = setup();
    disputes.findOne.mockResolvedValue(dispute({ status: 'RESOLVED' }));
    await expect(
      service.resolve('admin', 'd-1', {
        resolution: DISPUTE_RESOLUTION.REJECTED,
        note: 'again',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODE.INVALID_STATUS_TRANSITION });
  });

  it('refuses a full refund when nothing is left', async () => {
    const { service, sellerOrders, refunds } = setup();
    sellerOrders.findById.mockResolvedValue(
      sellerOrder({ items: [{ ...item, refundedQuantity: 2 }] }),
    );
    await expect(
      service.resolve('admin', 'd-1', {
        resolution: DISPUTE_RESOLUTION.FULL_REFUND,
        note: 'x',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODE.INVALID_STATUS_TRANSITION });
    expect(refunds.refundLocked).not.toHaveBeenCalled();
  });

  it('forbids admins from handling disputes they are a party to', async () => {
    const { service } = setup();
    await expect(service.startReview('seller', 'd-1')).rejects.toMatchObject({
      code: ERROR_CODE.SELF_MODERATION_FORBIDDEN,
    });
  });
});
