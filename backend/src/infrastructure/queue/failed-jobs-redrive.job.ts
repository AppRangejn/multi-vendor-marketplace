import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { Redis } from 'ioredis';
import {
  DI_TOKEN,
  JOB,
  METRIC_LABEL,
  QUEUE,
  QUEUE_REDRIVE,
  type QueueName,
} from '#common/constants/index.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { EventHandlerRegistry } from './event-handler.registry.js';
import { QueueRegistry } from './queue.registry.js';

export interface RedriveResult {
  redriven: number;
  abandoned: number;
}

const DECISION = {
  REDRIVE: 'redrive',
  SKIP: 'skip',
  ABANDON: 'abandon',
} as const;
type Decision = (typeof DECISION)[keyof typeof DECISION];

export const redriveCounterKey = (queue: QueueName, jobId: string): string =>
  `${QUEUE_REDRIVE.KEY_PREFIX}:${queue}:${jobId}`;

@Injectable()
export class FailedJobsRedriveJob implements ScheduledJob {
  readonly name = JOB.QUEUE_REDRIVE_FAILED;
  readonly queue = QUEUE.MAINTENANCE;
  readonly everyMs = QUEUE_REDRIVE.INTERVAL_MS;
  private readonly logger = new Logger(FailedJobsRedriveJob.name);

  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly queues: QueueRegistry,
    @Inject(DI_TOKEN.REDIS_CLIENT) private readonly redis: Redis,
    private readonly metrics: MetricsService,
  ) {}

  async run(): Promise<void> {
    const total: RedriveResult = { redriven: 0, abandoned: 0 };
    for (const queue of this.registry.queues()) {
      const result = await this.redriveQueue(queue);
      total.redriven += result.redriven;
      total.abandoned += result.abandoned;
    }
    if (total.redriven > 0 || total.abandoned > 0) {
      this.logger.warn(total, 'Failed queue jobs redriven');
    }
  }

  async redriveQueue(queue: QueueName): Promise<RedriveResult> {
    const result: RedriveResult = { redriven: 0, abandoned: 0 };
    let offset = 0;
    let scanned = 0;
    while (scanned < QUEUE_REDRIVE.MAX_SCANNED_PER_QUEUE) {
      const page = await this.queues
        .get(queue)
        .getFailed(offset, offset + QUEUE_REDRIVE.PAGE_SIZE - 1);
      if (page.length === 0) break;
      scanned += page.length;
      for (const job of page) {
        const decision = await this.redriveJob(queue, job);
        if (decision === DECISION.REDRIVE) result.redriven++;
        else offset++;
        if (decision === DECISION.ABANDON) result.abandoned++;
      }
    }
    return result;
  }

  private async redriveJob(queue: QueueName, job: Job): Promise<Decision> {
    if (!job.id || this.registry.jobFor(queue, job.name)) return DECISION.SKIP;

    const redrives = await this.countRedrive(queue, job.id);
    if (redrives > QUEUE_REDRIVE.MAX_REDRIVES) {
      if (redrives === QUEUE_REDRIVE.MAX_REDRIVES + 1) {
        this.metrics.queueJobsAbandoned.inc({ [METRIC_LABEL.QUEUE]: queue });
        this.logger.error(
          {
            queue,
            jobId: job.id,
            jobName: job.name,
            failedReason: job.failedReason,
          },
          'Queue job reached the redrive limit and needs manual attention',
        );
        return DECISION.ABANDON;
      }
      return DECISION.SKIP;
    }

    try {
      await job.retry('failed', { resetAttemptsMade: true });
    } catch (error) {
      this.logger.warn(
        { err: error, queue, jobId: job.id },
        'Could not redrive a failed queue job',
      );
      return DECISION.SKIP;
    }
    this.metrics.queueJobsRedriven.inc({ [METRIC_LABEL.QUEUE]: queue });
    return DECISION.REDRIVE;
  }

  private async countRedrive(queue: QueueName, jobId: string): Promise<number> {
    const key = redriveCounterKey(queue, jobId);
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, QUEUE_REDRIVE.COUNTER_TTL_SECONDS);
    }
    return count;
  }
}
