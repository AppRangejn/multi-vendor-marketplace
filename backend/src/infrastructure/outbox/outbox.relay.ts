import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DI_TOKEN,
  type DomainEventType,
  EVENT_ROUTING,
  OUTBOX_DEFAULTS,
  type AggregateType,
} from '#common/constants/index.js';
import type {
  DomainEvent,
  EventPayload,
} from '#common/types/domain-event.interface.js';
import type { Env } from '#config/env.schema.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { EventBus } from '#infrastructure/queue/event-bus.port.js';

interface OutboxRow {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  aggregate_version: number;
  event_type: string;
  payload: EventPayload;
  correlation_id: string | null;
  attempts: number;
  created_at: Date;
}

interface PublishFailure {
  row: OutboxRow;
  error: unknown;
}

const aggregateKey = (row: OutboxRow): string =>
  `${row.aggregate_type}:${row.aggregate_id}`;

export interface RelayBatchResult {
  published: number;
  failed: number;
  quarantined: number;
}

const DAY_MS = 86_400_000;

const toDomainEvent = (row: OutboxRow): DomainEvent => ({
  id: row.id,
  type: row.event_type as DomainEventType,
  aggregateType: row.aggregate_type as AggregateType,
  aggregateId: row.aggregate_id,
  aggregateVersion: row.aggregate_version,
  payload: row.payload,
  correlationId: row.correlation_id,
  occurredAt: row.created_at.toISOString(),
});

@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelay.name);
  private readonly pollIntervalMs: number;
  private readonly batchSize: number;
  private running = false;
  private loop?: Promise<void>;
  private wakeUp?: () => void;
  private lastPruneAt = 0;
  private failing = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(DI_TOKEN.EVENT_BUS) private readonly bus: EventBus,
    private readonly metrics: MetricsService,
    config: ConfigService<Env, true>,
  ) {
    this.pollIntervalMs = config.get('OUTBOX_POLL_INTERVAL_MS', {
      infer: true,
    });
    this.batchSize = config.get('OUTBOX_BATCH_SIZE', { infer: true });
  }

  onApplicationBootstrap(): void {
    this.running = true;
    this.loop = this.run();
  }

  async onModuleDestroy(): Promise<void> {
    this.running = false;
    this.wakeUp?.();
    await this.loop;
  }

  async relayBatch(): Promise<RelayBatchResult> {
    const result = await this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<OutboxRow[]>`
          SELECT o.id, o.aggregate_type, o.aggregate_id, o.aggregate_version,
                 o.event_type, o.payload, o.correlation_id, o.attempts,
                 o.created_at
          FROM outbox_events o
          WHERE o.published_at IS NULL AND o.quarantined_at IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM outbox_events earlier
              WHERE earlier.aggregate_type = o.aggregate_type
                AND earlier.aggregate_id = o.aggregate_id
                AND earlier.published_at IS NULL
                AND earlier.quarantined_at IS NULL
                AND earlier.attempts > 0
                AND (earlier.created_at, earlier.id) < (o.created_at, o.id)
            )
          ORDER BY o.created_at, o.id
          LIMIT ${this.batchSize}
          FOR UPDATE OF o SKIP LOCKED`;

        const deadline = Date.now() + OUTBOX_DEFAULTS.PUBLISH_BUDGET_MS;
        const blocked = new Set<string>();
        const publishedIds: string[] = [];
        const failures: PublishFailure[] = [];
        for (const row of rows) {
          if (Date.now() >= deadline) break;
          const aggregate = aggregateKey(row);
          if (blocked.has(aggregate)) continue;
          try {
            await this.publish(toDomainEvent(row));
            publishedIds.push(row.id);
            this.metrics.outboxPublishLag.observe(
              (Date.now() - row.created_at.getTime()) / 1000,
            );
          } catch (error) {
            blocked.add(aggregate);
            failures.push({ row, error });
            this.metrics.outboxPublishFailures.inc();
          }
        }

        if (publishedIds.length > 0) {
          await tx.outboxEvent.updateMany({
            where: { id: { in: publishedIds } },
            data: { publishedAt: new Date() },
          });
        }
        const quarantined = await this.recordFailures(
          tx,
          failures,
          publishedIds.length > 0,
        );
        return {
          published: publishedIds.length,
          failed: failures.length,
          quarantined,
        };
      },
      { timeout: OUTBOX_DEFAULTS.TRANSACTION_TIMEOUT_MS },
    );

    const [pending, quarantined] = await Promise.all([
      this.prisma.outboxEvent.count({
        where: { publishedAt: null, quarantinedAt: null },
      }),
      this.prisma.outboxEvent.count({
        where: { quarantinedAt: { not: null } },
      }),
    ]);
    this.metrics.outboxPending.set(pending);
    this.metrics.outboxQuarantined.set(quarantined);
    return result;
  }

  private async recordFailures(
    tx: PrismaTransactionClient,
    failures: readonly PublishFailure[],
    brokerReachable: boolean,
  ): Promise<number> {
    let quarantined = 0;
    for (const { row, error } of failures) {
      const attempts = row.attempts + 1;
      const quarantine =
        brokerReachable &&
        attempts >= OUTBOX_DEFAULTS.QUARANTINE_AFTER_ATTEMPTS;
      const lastError = String((error as Error).message ?? error).slice(
        0,
        OUTBOX_DEFAULTS.LAST_ERROR_MAX_LENGTH,
      );
      await tx.outboxEvent.update({
        where: { id: row.id },
        data: {
          attempts,
          lastError,
          ...(quarantine ? { quarantinedAt: new Date() } : {}),
        },
      });
      if (quarantine) {
        quarantined++;
        this.logger.error(
          {
            eventId: row.id,
            eventType: row.event_type,
            aggregateType: row.aggregate_type,
            aggregateId: row.aggregate_id,
            attempts,
            lastError,
          },
          'Outbox event quarantined after repeated publish failures',
        );
      }
    }
    return quarantined;
  }

  async prune(now = new Date()): Promise<void> {
    await this.prisma.outboxEvent.deleteMany({
      where: {
        publishedAt: {
          lt: new Date(
            now.getTime() - OUTBOX_DEFAULTS.PUBLISHED_RETENTION_DAYS * DAY_MS,
          ),
        },
      },
    });
    await this.prisma.processedEvent.deleteMany({
      where: {
        processedAt: {
          lt: new Date(
            now.getTime() - OUTBOX_DEFAULTS.PROCESSED_RETENTION_DAYS * DAY_MS,
          ),
        },
      },
    });
    await this.prisma.idempotencyKey.deleteMany({
      where: { expiresAt: { lt: now } },
    });
  }

  private async publish(event: DomainEvent): Promise<void> {
    const queues = EVENT_ROUTING[event.type];
    if (!queues) {
      throw new Error(`No queue routing for event type "${event.type}"`);
    }
    for (const queue of queues) await this.bus.publish(queue, event);
  }

  private async run(): Promise<void> {
    while (this.running) {
      let batchWasFull = false;
      try {
        const { published, failed } = await this.relayBatch();
        batchWasFull = published >= this.batchSize;
        this.reportFailures(failed);
        await this.pruneIfDue();
      } catch (error) {
        this.reportFailures(1, error);
      }
      if (this.running && !batchWasFull) await this.sleep(this.pollIntervalMs);
    }
  }

  private reportFailures(failed: number, error?: unknown): void {
    if (failed > 0 && !this.failing) {
      this.logger.error(
        { err: error, failed },
        'Outbox relay failed to publish events, retrying',
      );
    } else if (failed === 0 && this.failing) {
      this.logger.log('Outbox relay recovered');
    }
    this.failing = failed > 0;
  }

  private async pruneIfDue(): Promise<void> {
    if (Date.now() - this.lastPruneAt < OUTBOX_DEFAULTS.PRUNE_INTERVAL_MS)
      return;
    this.lastPruneAt = Date.now();
    await this.prune();
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.wakeUp = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
}
