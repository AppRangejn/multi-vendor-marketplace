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
  created_at: Date;
}

export interface RelayBatchResult {
  published: number;
  failed: number;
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
          SELECT id, aggregate_type, aggregate_id, aggregate_version,
                 event_type, payload, correlation_id, created_at
          FROM outbox_events
          WHERE published_at IS NULL
          ORDER BY created_at, id
          LIMIT ${this.batchSize}
          FOR UPDATE SKIP LOCKED`;

        const publishedIds: string[] = [];
        let failed = 0;
        for (const row of rows) {
          try {
            await this.publish(toDomainEvent(row));
            publishedIds.push(row.id);
            this.metrics.outboxPublishLag.observe(
              (Date.now() - row.created_at.getTime()) / 1000,
            );
          } catch (error) {
            failed++;
            this.metrics.outboxPublishFailures.inc();
            await tx.outboxEvent.update({
              where: { id: row.id },
              data: {
                attempts: { increment: 1 },
                lastError: String((error as Error).message ?? error).slice(
                  0,
                  OUTBOX_DEFAULTS.LAST_ERROR_MAX_LENGTH,
                ),
              },
            });
            break;
          }
        }

        if (publishedIds.length > 0) {
          await tx.outboxEvent.updateMany({
            where: { id: { in: publishedIds } },
            data: { publishedAt: new Date() },
          });
        }
        return { published: publishedIds.length, failed };
      },
      { timeout: OUTBOX_DEFAULTS.TRANSACTION_TIMEOUT_MS },
    );

    this.metrics.outboxPending.set(
      await this.prisma.outboxEvent.count({ where: { publishedAt: null } }),
    );
    return result;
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
