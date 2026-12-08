import type { ConfigService } from '@nestjs/config';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { EventBus } from '#infrastructure/queue/event-bus.port.js';
import { OutboxRelay } from './outbox.relay.js';

const row = (id: string, type: string = DOMAIN_EVENT.SELLER_REJECTED) => ({
  id,
  aggregate_type: 'seller',
  aggregate_id: 'seller-1',
  aggregate_version: 2,
  event_type: type,
  payload: { reason: 'docs' },
  correlation_id: 'corr-1',
  created_at: new Date(Date.now() - 1000),
});

function setup(rows: ReturnType<typeof row>[]) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue(rows),
    outboxEvent: { update: vi.fn(), updateMany: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
    outboxEvent: { count: vi.fn().mockResolvedValue(0) },
  };
  const bus = { publish: vi.fn() };
  const metrics = {
    outboxPublishLag: { observe: vi.fn() },
    outboxPublishFailures: { inc: vi.fn() },
    outboxPending: { set: vi.fn() },
  };
  const config = {
    get: (key: string) =>
      ({ OUTBOX_POLL_INTERVAL_MS: 50, OUTBOX_BATCH_SIZE: 10 })[key],
  } as unknown as ConfigService<Env, true>;
  const relay = new OutboxRelay(
    prisma as unknown as PrismaService,
    bus as unknown as EventBus,
    metrics as unknown as MetricsService,
    config,
  );
  return { relay, tx, bus, metrics, prisma };
}

describe('OutboxRelay', () => {
  it('publishes each event to every routed queue and marks it published', async () => {
    const { relay, tx, bus } = setup([
      row('e1', DOMAIN_EVENT.CATEGORY_CHANGED),
      row('e2'),
    ]);

    await expect(relay.relayBatch()).resolves.toEqual({
      published: 2,
      failed: 0,
    });

    expect(
      bus.publish.mock.calls.map(([queue, event]) => [queue, event.id]),
    ).toEqual([
      [QUEUE.SEARCH_SYNC, 'e1'],
      [QUEUE.CACHE_INVALIDATION, 'e1'],
      [QUEUE.NOTIFICATIONS, 'e2'],
    ]);
    expect(bus.publish.mock.calls[0][1]).toMatchObject({
      type: DOMAIN_EVENT.CATEGORY_CHANGED,
      aggregateType: 'seller',
      aggregateVersion: 2,
      correlationId: 'corr-1',
      payload: { reason: 'docs' },
    });
    expect(tx.outboxEvent.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1', 'e2'] } },
      data: { publishedAt: expect.any(Date) },
    });
  });

  it('records the failure and stops the batch to keep later events in order', async () => {
    const { relay, tx, bus, metrics } = setup([
      row('e1'),
      row('e2'),
      row('e3'),
    ]);
    bus.publish
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('redis down'));

    await expect(relay.relayBatch()).resolves.toEqual({
      published: 1,
      failed: 1,
    });

    expect(bus.publish).toHaveBeenCalledTimes(2);
    expect(tx.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: 'e2' },
      data: { attempts: { increment: 1 }, lastError: 'redis down' },
    });
    expect(tx.outboxEvent.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1'] } },
      data: { publishedAt: expect.any(Date) },
    });
    expect(metrics.outboxPublishFailures.inc).toHaveBeenCalledTimes(1);
  });

  it('treats an unknown event type as a publish failure', async () => {
    const { relay, bus, tx } = setup([row('e1', 'legacy.event')]);
    await expect(relay.relayBatch()).resolves.toEqual({
      published: 0,
      failed: 1,
    });
    expect(bus.publish).not.toHaveBeenCalled();
    expect(tx.outboxEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastError: expect.stringContaining('No queue routing'),
        }),
      }),
    );
    expect(tx.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('updates the pending gauge after each batch', async () => {
    const { relay, prisma, metrics } = setup([]);
    prisma.outboxEvent.count.mockResolvedValue(7);
    await relay.relayBatch();
    expect(metrics.outboxPending.set).toHaveBeenCalledWith(7);
  });
});
