import { ERROR_CODE } from '#common/constants/index.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import { hashPayload, IdempotencyService } from './idempotency.service.js';

const request = { userId: 'u1', scope: 'checkout' as const, key: 'key-12345' };

function setup(stored: Record<string, unknown> | null = null) {
  const tx = {
    idempotencyKey: {
      deleteMany: vi.fn(),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
    },
  };
  const prisma = {
    idempotencyKey: { findUnique: vi.fn().mockResolvedValue(stored) },
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  return {
    service: new IdempotencyService(prisma as unknown as PrismaService),
    prisma,
    tx,
  };
}

describe('hashPayload', () => {
  it('ignores key order and undefined fields', () => {
    expect(hashPayload({ a: 1, b: { c: 2, d: 3 } })).toBe(
      hashPayload({ b: { d: 3, c: 2 }, a: 1, e: undefined }),
    );
    expect(hashPayload(undefined)).toBe(hashPayload({}));
    expect(hashPayload({ a: 1 })).not.toBe(hashPayload({ a: 2 }));
  });
});

describe('IdempotencyService', () => {
  it('runs the work once and stores its response in the same transaction', async () => {
    const { service, tx } = setup();
    const work = vi.fn().mockResolvedValue({ id: 'order-1' });

    const outcome = await service.run({ ...request, payload: {} }, work);

    expect(outcome).toEqual({ value: { id: 'order-1' }, replayed: false });
    expect(work).toHaveBeenCalledWith(tx);
    expect(tx.idempotencyKey.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { responseStatus: 201, responseBody: { id: 'order-1' } },
      }),
    );
  });

  it('replays a stored response without running the work', async () => {
    const { service, prisma } = setup({
      requestHash: hashPayload({ expectedTotal: 5 }),
      responseBody: { id: 'order-1' },
      expiresAt: new Date(Date.now() + 60_000),
    });
    const work = vi.fn();

    const outcome = await service.run(
      { ...request, payload: { expectedTotal: 5 } },
      work,
    );

    expect(outcome).toEqual({ value: { id: 'order-1' }, replayed: true });
    expect(work).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects reusing a key for a different request', async () => {
    const { service } = setup({
      requestHash: hashPayload({ expectedTotal: 5 }),
      responseBody: {},
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      service.run({ ...request, payload: { expectedTotal: 6 } }, vi.fn()),
    ).rejects.toMatchObject({ code: ERROR_CODE.IDEMPOTENCY_KEY_REUSED });
  });

  it('replays the winner when a concurrent request committed first', async () => {
    const { service, tx } = setup();
    tx.idempotencyKey.createMany.mockResolvedValue({ count: 0 });
    tx.idempotencyKey.findUniqueOrThrow.mockResolvedValue({
      requestHash: hashPayload({}),
      responseBody: { id: 'winner' },
    });
    const work = vi.fn();

    const outcome = await service.run({ ...request, payload: {} }, work);

    expect(outcome).toEqual({ value: { id: 'winner' }, replayed: true });
    expect(work).not.toHaveBeenCalled();
  });

  it('treats an expired key as new', async () => {
    const { service, tx } = setup({
      requestHash: 'other',
      responseBody: {},
      expiresAt: new Date(Date.now() - 1),
    });
    const work = vi.fn().mockResolvedValue({ id: 'fresh' });

    const outcome = await service.run({ ...request, payload: {} }, work);

    expect(outcome.replayed).toBe(false);
    expect(tx.idempotencyKey.deleteMany).toHaveBeenCalled();
  });
});
