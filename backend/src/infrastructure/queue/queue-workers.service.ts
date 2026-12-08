import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { type Job, Worker } from 'bullmq';
import { CLS_ID, ClsService } from 'nestjs-cls';
import {
  JOB_RESULT,
  METRIC_LABEL,
  type QueueName,
  WORKER_CONCURRENCY,
} from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { EventHandlerRegistry } from './event-handler.registry.js';
import { QueueRegistry } from './queue.registry.js';

@Injectable()
export class QueueWorkersService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(QueueWorkersService.name);
  private readonly workers: Worker<DomainEvent>[] = [];

  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly queues: QueueRegistry,
    private readonly cls: ClsService,
    private readonly metrics: MetricsService,
  ) {}

  onApplicationBootstrap(): void {
    for (const queue of this.registry.queues()) {
      const worker = new Worker<DomainEvent>(
        queue,
        (job) => this.process(queue, job),
        {
          connection: this.queues.connection,
          concurrency: WORKER_CONCURRENCY[queue],
        },
      );
      worker.on('failed', (job, error) => this.onFailed(queue, job, error));
      worker.on('error', (error) =>
        this.logger.error({ err: error, queue }, 'Queue worker error'),
      );
      this.workers.push(worker);
    }
    if (this.workers.length > 0) {
      this.logger.log(`Consuming queues: ${this.registry.queues().join(', ')}`);
    }
  }

  async process(queue: QueueName, job: Job<DomainEvent>): Promise<void> {
    const event = job.data;
    await this.cls.run(async () => {
      this.cls.set(CLS_ID, event.correlationId ?? event.id);
      const stopTimer = this.metrics.queueJobDuration.startTimer({
        [METRIC_LABEL.QUEUE]: queue,
      });
      try {
        for (const handler of this.registry.handlersFor(queue, event.type)) {
          await handler.handle(event);
        }
        stopTimer({ [METRIC_LABEL.RESULT]: JOB_RESULT.COMPLETED });
      } catch (error) {
        stopTimer({ [METRIC_LABEL.RESULT]: JOB_RESULT.FAILED });
        throw error;
      }
    });
  }

  private onFailed(
    queue: QueueName,
    job: Job<DomainEvent> | undefined,
    error: Error,
  ): void {
    const exhausted = !!job && job.attemptsMade >= (job.opts.attempts ?? 1);
    const context = {
      err: error,
      queue,
      jobId: job?.id,
      eventType: job?.data.type,
      correlationId: job?.data.correlationId,
      attemptsMade: job?.attemptsMade,
    };
    if (exhausted) {
      this.metrics.queueJobsFailed.inc({ [METRIC_LABEL.QUEUE]: queue });
      this.logger.error(context, 'Queue job exhausted all attempts');
    } else {
      this.logger.warn(context, 'Queue job failed, will retry');
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    this.workers.length = 0;
  }
}
