import type { ConfigService } from '@nestjs/config';
import {
  DOMAIN_EVENT,
  OUTBOX_DEFAULTS,
  QUEUE,
} from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { EventBus } from '#infrastructure/queue/event-bus.port.js';
import { OutboxRelay } from './outbox.relay.js';

const row = (
  id: string,
  type: string = DOMAIN_EVENT.SELLER_REJECTED,
  aggregateId = 'seller-1',
  attempts = 0,
) => ({
  id,
  aggregate_type: 'seller',
  aggregate_id: aggregateId,
  aggregate_version: 2,
  event_type: type,
  payload: { reason: 'docs' },
  correlation_id: 'corr-1',
  attempts,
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
    outboxQuarantined: { set: vi.fn() },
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
      quarantined: 0,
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

  it('holds back only the failing aggregate and keeps publishing the others', async () => {
    const { relay, tx, bus, metrics } = setup([
      row('a1', DOMAIN_EVENT.SELLER_REJECTED, 'seller-a'),
      row('b1', DOMAIN_EVENT.SELLER_REJECTED, 'seller-b'),
      row('a2', DOMAIN_EVENT.SELLER_REJECTED, 'seller-a'),
      row('c1', DOMAIN_EVENT.SELLER_REJECTED, 'seller-c'),
    ]);
    bus.publish.mockImplementation((_queue: string, event: { id: string }) =>
      event.id === 'a1'
        ? Promise.reject(new Error('payload rejected'))
        : Promise.resolve(),
    );

    await expect(relay.relayBatch()).resolves.toEqual({
      published: 2,
      failed: 1,
      quarantined: 0,
    });

    expect(bus.publish.mock.calls.map(([, event]) => event.id)).toEqual([
      'a1',
      'b1',
      'c1',
    ]);
    expect(tx.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { attempts: 1, lastError: 'payload rejected' },
    });
    expect(tx.outboxEvent.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['b1', 'c1'] } },
      data: { publishedAt: expect.any(Date) },
    });
    expect(metrics.outboxPublishFailures.inc).toHaveBeenCalledTimes(1);
  });

  it('only asks for the head of an aggregate whose earlier event keeps failing', async () => {
    const { relay, tx } = setup([]);
    await relay.relayBatch();
    const sql = (tx.$queryRaw.mock.calls[0][0] as string[]).join('?');
    expect(sql).toContain('quarantined_at IS NULL');
    expect(sql).toMatch(/NOT EXISTS[\s\S]*earlier\.attempts > 0/);
  });

  it('quarantines an event that keeps failing while others get through', async () => {
    const { relay, tx, bus } = setup([
      row(
        'poison',
        DOMAIN_EVENT.SELLER_REJECTED,
        'seller-a',
        OUTBOX_DEFAULTS.QUARANTINE_AFTER_ATTEMPTS - 1,
      ),
      row('ok', DOMAIN_EVENT.SELLER_REJECTED, 'seller-b'),
    ]);
    bus.publish
      .mockRejectedValueOnce(new Error('payload rejected'))
      .mockResolvedValueOnce(undefined);

    await expect(relay.relayBatch()).resolves.toEqual({
      published: 1,
      failed: 1,
      quarantined: 1,
    });
    expect(tx.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: 'poison' },
      data: {
        attempts: OUTBOX_DEFAULTS.QUARANTINE_AFTER_ATTEMPTS,
        lastError: 'payload rejected',
        quarantinedAt: expect.any(Date),
      },
    });
  });

  it('never quarantines while the broker is down for everyone', async () => {
    const { relay, tx, bus } = setup([
      row(
        'e1',
        DOMAIN_EVENT.SELLER_REJECTED,
        'seller-a',
        OUTBOX_DEFAULTS.QUARANTINE_AFTER_ATTEMPTS + 10,
      ),
      row('e2', DOMAIN_EVENT.SELLER_REJECTED, 'seller-b'),
    ]);
    bus.publish.mockRejectedValue(new Error('redis down'));

    await expect(relay.relayBatch()).resolves.toEqual({
      published: 0,
      failed: 2,
      quarantined: 0,
    });
    for (const call of tx.outboxEvent.update.mock.calls) {
      expect(call[0].data).not.toHaveProperty('quarantinedAt');
    }
    expect(tx.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('stops publishing once the batch runs out of time', async () => {
    vi.useFakeTimers();
    try {
      const { relay, bus } = setup([
        row('e1', DOMAIN_EVENT.SELLER_REJECTED, 'seller-a'),
        row('e2', DOMAIN_EVENT.SELLER_REJECTED, 'seller-b'),
      ]);
      bus.publish.mockImplementation(() => {
        vi.advanceTimersByTime(OUTBOX_DEFAULTS.PUBLISH_BUDGET_MS);
        return Promise.reject(new Error('timed out'));
      });

      await expect(relay.relayBatch()).resolves.toMatchObject({ failed: 1 });
      expect(bus.publish).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('treats an unknown event type as a publish failure', async () => {
    const { relay, bus, tx } = setup([row('e1', 'legacy.event')]);
    await expect(relay.relayBatch()).resolves.toEqual({
      published: 0,
      failed: 1,
      quarantined: 0,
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

  it('updates the pending and quarantined gauges after each batch', async () => {
    const { relay, prisma, metrics } = setup([]);
    prisma.outboxEvent.count.mockResolvedValueOnce(7).mockResolvedValueOnce(2);
    await relay.relayBatch();
    expect(metrics.outboxPending.set).toHaveBeenCalledWith(7);
    expect(metrics.outboxQuarantined.set).toHaveBeenCalledWith(2);
    expect(prisma.outboxEvent.count).toHaveBeenCalledWith({
      where: { publishedAt: null, quarantinedAt: null },
    });
  });
});
