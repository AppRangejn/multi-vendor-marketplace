import type { Job } from 'bullmq';
import type { Mock } from 'vitest';
import type { Redis } from 'ioredis';
import {
  DOMAIN_EVENT,
  JOB,
  QUEUE,
  QUEUE_REDRIVE,
} from '#common/constants/index.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { EventHandlerRegistry } from './event-handler.registry.js';
import {
  FailedJobsRedriveJob,
  redriveCounterKey,
} from './failed-jobs-redrive.job.js';
import type { QueueRegistry } from './queue.registry.js';

interface FakeJob {
  id: string;
  name: string;
  failedReason: string;
  retry: Mock<() => Promise<void>>;
}

const failedJob = (id: string, name: string = DOMAIN_EVENT.SELLER_REJECTED) =>
  ({
    id,
    name,
    failedReason: 'boom',
    retry: vi.fn<() => Promise<void>>(),
  }) satisfies FakeJob;

function setup(initial: FakeJob[], counters: Record<string, number> = {}) {
  let failed = [...initial];
  for (const job of failed) {
    job.retry.mockImplementation(() => {
      failed = failed.filter((candidate) => candidate !== job);
      return Promise.resolve();
    });
  }
  const getFailed = vi.fn((start: number, end: number) =>
    Promise.resolve(failed.slice(start, end + 1) as unknown as Job[]),
  );
  const queues = {
    get: vi.fn(() => ({ getFailed })),
  } as unknown as QueueRegistry;
  const redis = {
    incr: vi.fn((key: string) => {
      counters[key] = (counters[key] ?? 0) + 1;
      return Promise.resolve(counters[key]);
    }),
    expire: vi.fn(),
  };
  const metrics = {
    queueJobsRedriven: { inc: vi.fn() },
    queueJobsAbandoned: { inc: vi.fn() },
  };
  const registry = new EventHandlerRegistry();
  registry.register({
    consumer: 'test.notifications',
    queue: QUEUE.NOTIFICATIONS,
    events: [DOMAIN_EVENT.SELLER_REJECTED],
    handle: () => Promise.resolve(),
  });
  const job = new FailedJobsRedriveJob(
    registry,
    queues,
    redis as unknown as Redis,
    metrics as unknown as MetricsService,
  );
  return { job, registry, redis, metrics, getFailed, counters };
}

describe('FailedJobsRedriveJob', () => {
  it('moves failed event jobs back to the queue with a fresh attempt budget', async () => {
    const jobs = [failedJob('a'), failedJob('b')];
    const { job, redis, metrics } = setup(jobs);

    const result = await job.redriveQueue(QUEUE.NOTIFICATIONS);

    expect(result).toEqual({ redriven: 2, abandoned: 0 });
    for (const failed of jobs) {
      expect(failed.retry).toHaveBeenCalledWith('failed', {
        resetAttemptsMade: true,
      });
    }
    expect(redis.expire).toHaveBeenCalledWith(
      redriveCounterKey(QUEUE.NOTIFICATIONS, 'a'),
      QUEUE_REDRIVE.COUNTER_TTL_SECONDS,
    );
    expect(metrics.queueJobsRedriven.inc).toHaveBeenCalledTimes(2);
  });

  it('leaves failed runs of scheduled jobs alone', async () => {
    const scheduled = failedJob('repeat:1', JOB.PAYMENT_TIMEOUT_SWEEP);
    const { job, registry } = setup([scheduled]);
    registry.registerJob({
      name: JOB.PAYMENT_TIMEOUT_SWEEP,
      queue: QUEUE.PAYMENTS,
      everyMs: 1_000,
      run: () => Promise.resolve(),
    });

    const result = await job.redriveQueue(QUEUE.PAYMENTS);

    expect(result).toEqual({ redriven: 0, abandoned: 0 });
    expect(scheduled.retry).not.toHaveBeenCalled();
  });

  it('abandons a job once it reaches the redrive limit and reports it once', async () => {
    const stuck = failedJob('stuck');
    const fresh = failedJob('fresh');
    const key = redriveCounterKey(QUEUE.NOTIFICATIONS, 'stuck');
    const { job, metrics, counters } = setup([stuck, fresh], {
      [key]: QUEUE_REDRIVE.MAX_REDRIVES,
    });

    expect(await job.redriveQueue(QUEUE.NOTIFICATIONS)).toEqual({
      redriven: 1,
      abandoned: 1,
    });
    expect(await job.redriveQueue(QUEUE.NOTIFICATIONS)).toEqual({
      redriven: 0,
      abandoned: 0,
    });

    expect(stuck.retry).not.toHaveBeenCalled();
    expect(fresh.retry).toHaveBeenCalledTimes(1);
    expect(metrics.queueJobsAbandoned.inc).toHaveBeenCalledTimes(1);
    expect(counters[key]).toBe(QUEUE_REDRIVE.MAX_REDRIVES + 2);
  });

  it('keeps going when a single job cannot be retried', async () => {
    const broken = failedJob('broken');
    const healthy = failedJob('healthy');
    const { job } = setup([broken, healthy]);
    broken.retry.mockRejectedValue(new Error('job is locked'));

    expect(await job.redriveQueue(QUEUE.NOTIFICATIONS)).toEqual({
      redriven: 1,
      abandoned: 0,
    });
    expect(healthy.retry).toHaveBeenCalled();
  });

  it('pages through failed jobs it has to skip', async () => {
    const skipped = Array.from({ length: QUEUE_REDRIVE.PAGE_SIZE }, (_, i) =>
      failedJob(`old-${i}`),
    );
    const counters = Object.fromEntries(
      skipped.map((failed) => [
        redriveCounterKey(QUEUE.NOTIFICATIONS, failed.id),
        QUEUE_REDRIVE.MAX_REDRIVES + 5,
      ]),
    );
    const tail = failedJob('tail');
    const { job, getFailed } = setup([...skipped, tail], counters);

    expect(await job.redriveQueue(QUEUE.NOTIFICATIONS)).toEqual({
      redriven: 1,
      abandoned: 0,
    });
    expect(getFailed).toHaveBeenCalledWith(
      QUEUE_REDRIVE.PAGE_SIZE,
      2 * QUEUE_REDRIVE.PAGE_SIZE - 1,
    );
    expect(tail.retry).toHaveBeenCalled();
  });

  it('sweeps every queue that has consumers', async () => {
    const { job, registry } = setup([]);
    const spy = vi
      .spyOn(job, 'redriveQueue')
      .mockResolvedValue({ redriven: 0, abandoned: 0 });

    await job.run();

    expect(spy.mock.calls.map(([queue]) => queue)).toEqual(registry.queues());
  });
});
