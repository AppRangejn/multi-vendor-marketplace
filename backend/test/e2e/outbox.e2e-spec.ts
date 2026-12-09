import { randomUUID } from 'node:crypto';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import { CLS_ID, ClsService } from 'nestjs-cls';
import {
  AGGREGATE,
  DI_TOKEN,
  DOMAIN_EVENT,
  OUTBOX_DEFAULTS,
  QUEUE,
} from '../../src/common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '../../src/common/types/domain-event.interface.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { InboxService } from '../../src/infrastructure/outbox/inbox.service.js';
import { OutboxWriter } from '../../src/infrastructure/outbox/outbox.writer.js';
import { QueueRegistry } from '../../src/infrastructure/queue/queue.registry.js';
import { createTestWorker } from '../utils/create-test-worker.js';

const CONSUMER = 'e2e.seller-rejected';

class RecordingHandler implements DomainEventHandler {
  readonly consumer = CONSUMER;
  readonly queue = QUEUE.NOTIFICATIONS;
  readonly events = [DOMAIN_EVENT.SELLER_REJECTED];
  readonly effects = new Map<string, number>();
  readonly deliveries = new Map<string, number>();
  readonly failFirstAttemptFor = new Set<string>();
  inbox!: InboxService;

  async handle(event: DomainEvent): Promise<void> {
    this.deliveries.set(event.id, (this.deliveries.get(event.id) ?? 0) + 1);
    if (this.failFirstAttemptFor.delete(event.aggregateId)) {
      throw new Error('transient failure');
    }
    await this.inbox.processOnce(this.consumer, event, () => {
      this.effects.set(event.id, (this.effects.get(event.id) ?? 0) + 1);
      return Promise.resolve();
    });
  }
}

describe('Transactional outbox & idempotent consumers (e2e)', () => {
  let worker: TestingModule;
  let prisma: PrismaService;
  let writer: OutboxWriter;
  let cls: ClsService;
  let queues: QueueRegistry;
  const handler = new RecordingHandler();

  const newEvent = (aggregateId = randomUUID()) => ({
    type: DOMAIN_EVENT.SELLER_REJECTED,
    aggregateType: AGGREGATE.SELLER,
    aggregateId,
    payload: { reason: 'missing documents' },
  });

  const outboxRowFor = (aggregateId: string) =>
    prisma.outboxEvent.findFirst({ where: { aggregateId } });

  beforeAll(async () => {
    worker = await createTestWorker([handler], async (moduleRef) => {
      await moduleRef.get<Redis>(DI_TOKEN.REDIS_CLIENT).flushdb();
      const db = moduleRef.get(PrismaService);
      await db.outboxEvent.deleteMany();
      await db.processedEvent.deleteMany();
    });
    prisma = worker.get(PrismaService);
    writer = worker.get(OutboxWriter);
    cls = worker.get(ClsService);
    queues = worker.get(QueueRegistry);
    handler.inbox = worker.get(InboxService);
  });

  afterAll(async () => {
    await worker.close();
  });

  it('drops the event together with a rolled back transaction', async () => {
    const aggregateId = randomUUID();
    await expect(
      prisma.$transaction(async (tx) => {
        await writer.append(tx, newEvent(aggregateId));
        throw new Error('business rule violated');
      }),
    ).rejects.toThrow('business rule violated');

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await outboxRowFor(aggregateId)).toBeNull();
    expect([...handler.deliveries.keys()]).toHaveLength(0);
  });

  it('delivers a committed event to its consumer with the request correlation id', async () => {
    const correlationId = 'e2e-corr-outbox';
    const otherAggregate = randomUUID();
    await cls.run(async () => {
      cls.set(CLS_ID, correlationId);
      await prisma.$transaction((tx) =>
        writer.append(tx, newEvent(otherAggregate)),
      );
    });

    await vi.waitFor(
      async () => {
        const row = await outboxRowFor(otherAggregate);
        expect(row?.publishedAt).toBeInstanceOf(Date);
        expect(handler.effects.get(row!.id)).toBe(1);
      },
      { timeout: 10_000, interval: 100 },
    );

    const row = (await outboxRowFor(otherAggregate))!;
    expect(row.correlationId).toBe(correlationId);
    const job = await queues.get(QUEUE.NOTIFICATIONS).getJob(row.id);
    expect(job?.data).toMatchObject({
      id: row.id,
      type: DOMAIN_EVENT.SELLER_REJECTED,
      aggregateId: otherAggregate,
      correlationId,
    });
  });

  it('applies the effect once when the same event is delivered again', async () => {
    const aggregateId = randomUUID();
    await prisma.$transaction((tx) => writer.append(tx, newEvent(aggregateId)));

    let event!: DomainEvent;
    await vi.waitFor(
      async () => {
        const row = await outboxRowFor(aggregateId);
        expect(handler.effects.get(row?.id ?? '')).toBe(1);
        event = (await queues.get(QUEUE.NOTIFICATIONS).getJob(row!.id))!.data;
      },
      { timeout: 10_000, interval: 100 },
    );

    const queue = queues.get(QUEUE.NOTIFICATIONS);
    await Promise.all(
      [1, 2].map((n) =>
        queue.add(event.type, event, { jobId: `${event.id}-redelivery-${n}` }),
      ),
    );

    await vi.waitFor(() => expect(handler.deliveries.get(event.id)).toBe(3), {
      timeout: 10_000,
      interval: 100,
    });
    expect(handler.effects.get(event.id)).toBe(1);
    expect(
      await prisma.processedEvent.count({
        where: { consumer: CONSUMER, eventId: event.id },
      }),
    ).toBe(1);
  });

  it('retries a failed handler until the effect is applied exactly once', async () => {
    const aggregateId = randomUUID();
    handler.failFirstAttemptFor.add(aggregateId);
    await prisma.$transaction((tx) => writer.append(tx, newEvent(aggregateId)));
    const row = (await outboxRowFor(aggregateId))!;

    await vi.waitFor(() => expect(handler.effects.get(row.id)).toBe(1), {
      timeout: 15_000,
      interval: 100,
    });
    expect(handler.deliveries.get(row.id)).toBeGreaterThanOrEqual(2);
  });

  it('deduplicates the queue job when the relay republishes the same event', async () => {
    const aggregateId = randomUUID();
    await prisma.$transaction((tx) => writer.append(tx, newEvent(aggregateId)));
    const row = await vi.waitFor(
      async () => {
        const found = await outboxRowFor(aggregateId);
        expect(found?.publishedAt).toBeInstanceOf(Date);
        return found!;
      },
      { timeout: 10_000, interval: 100 },
    );

    await prisma.outboxEvent.update({
      where: { id: row.id },
      data: { publishedAt: null },
    });
    await vi.waitFor(
      async () =>
        expect((await outboxRowFor(aggregateId))?.publishedAt).toBeInstanceOf(
          Date,
        ),
      { timeout: 10_000, interval: 100 },
    );
    await vi.waitFor(() => expect(handler.effects.get(row.id)).toBe(1), {
      timeout: 10_000,
      interval: 100,
    });
    expect(handler.effects.get(row.id)).toBe(1);
  });

  it('isolates a poison event to its own aggregate and quarantines it', async () => {
    const poisoned = randomUUID();
    const bystander = randomUUID();
    const poison = await prisma.outboxEvent.create({
      data: {
        aggregateType: AGGREGATE.SELLER,
        aggregateId: poisoned,
        aggregateVersion: 1,
        eventType: 'legacy.event',
        payload: {},
      },
    });
    await prisma.$transaction((tx) => writer.append(tx, newEvent(poisoned)));
    await prisma.$transaction((tx) => writer.append(tx, newEvent(bystander)));

    await vi.waitFor(
      async () => {
        expect((await outboxRowFor(bystander))?.publishedAt).toBeInstanceOf(
          Date,
        );
        const head = await prisma.outboxEvent.findUniqueOrThrow({
          where: { id: poison.id },
        });
        expect(head.attempts).toBeGreaterThan(0);
        expect(head.lastError).toContain('No queue routing');
      },
      { timeout: 10_000, interval: 100 },
    );
    const held = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: poisoned, eventType: DOMAIN_EVENT.SELLER_REJECTED },
    });
    expect(held.publishedAt).toBeNull();

    await prisma.outboxEvent.update({
      where: { id: poison.id },
      data: { attempts: OUTBOX_DEFAULTS.QUARANTINE_AFTER_ATTEMPTS - 1 },
    });
    await prisma.$transaction((tx) => writer.append(tx, newEvent()));

    await vi.waitFor(
      async () => {
        const head = await prisma.outboxEvent.findUniqueOrThrow({
          where: { id: poison.id },
        });
        expect(head.quarantinedAt).toBeInstanceOf(Date);
        expect(head.publishedAt).toBeNull();
        const released = await prisma.outboxEvent.findUniqueOrThrow({
          where: { id: held.id },
        });
        expect(released.publishedAt).toBeInstanceOf(Date);
        expect(handler.effects.get(held.id)).toBe(1);
      },
      { timeout: 10_000, interval: 100 },
    );
  });
});
