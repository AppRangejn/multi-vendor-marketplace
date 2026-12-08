import type { Job } from 'bullmq';
import { CLS_ID, ClsModule, ClsService } from 'nestjs-cls';
import { Test } from '@nestjs/testing';
import { DOMAIN_EVENT, JOB, QUEUE } from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { EventHandlerRegistry } from './event-handler.registry.js';
import type { QueueRegistry } from './queue.registry.js';
import { QueueWorkersService } from './queue-workers.service.js';

const event: DomainEvent = {
  id: 'event-1',
  type: DOMAIN_EVENT.SELLER_REJECTED,
  aggregateType: 'seller',
  aggregateId: 'seller-1',
  aggregateVersion: 1,
  payload: {},
  correlationId: 'corr-from-request',
  occurredAt: new Date().toISOString(),
};

async function setup() {
  const moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot({ global: true })],
  }).compile();
  const cls = moduleRef.get(ClsService);
  const stopTimer = vi.fn();
  const metrics = {
    queueJobDuration: { startTimer: vi.fn(() => stopTimer) },
  } as unknown as MetricsService;
  const registry = new EventHandlerRegistry();
  const service = new QueueWorkersService(
    registry,
    {} as QueueRegistry,
    cls,
    metrics,
  );
  return { service, registry, cls, stopTimer };
}

const job = (data: DomainEvent) => ({ data }) as Job<DomainEvent>;

describe('QueueWorkersService', () => {
  it('refuses to start when a routed event has no consumer', async () => {
    const { service } = await setup();
    await expect(service.onApplicationBootstrap()).rejects.toThrow(
      /without a consumer/,
    );
  });

  it('runs matching handlers with the event correlation id in context', async () => {
    const { service, registry, cls, stopTimer } = await setup();
    const seen: unknown[] = [];
    registry.register({
      consumer: 'test.consumer',
      queue: QUEUE.NOTIFICATIONS,
      events: [DOMAIN_EVENT.SELLER_REJECTED],
      handle: () => {
        seen.push(cls.get(CLS_ID));
        return Promise.resolve();
      },
    });

    await service.process(QUEUE.NOTIFICATIONS, job(event));

    expect(seen).toEqual(['corr-from-request']);
    expect(stopTimer).toHaveBeenCalledWith({ result: 'completed' });
  });

  it('falls back to the event id when there is no correlation id', async () => {
    const { service, registry, cls } = await setup();
    let seen: unknown;
    registry.register({
      consumer: 'test.consumer',
      queue: QUEUE.NOTIFICATIONS,
      events: [DOMAIN_EVENT.SELLER_REJECTED],
      handle: () => {
        seen = cls.getId();
        return Promise.resolve();
      },
    });
    await service.process(
      QUEUE.NOTIFICATIONS,
      job({ ...event, correlationId: null }),
    );
    expect(seen).toBe('event-1');
  });

  it('rethrows handler errors so BullMQ retries the job', async () => {
    const { service, registry, stopTimer } = await setup();
    registry.register({
      consumer: 'test.consumer',
      queue: QUEUE.NOTIFICATIONS,
      events: [DOMAIN_EVENT.SELLER_REJECTED],
      handle: () => Promise.reject(new Error('boom')),
    });
    await expect(
      service.process(QUEUE.NOTIFICATIONS, job(event)),
    ).rejects.toThrow('boom');
    expect(stopTimer).toHaveBeenCalledWith({ result: 'failed' });
  });

  it('runs scheduled jobs by name with the job id as correlation id', async () => {
    const { service, registry, cls, stopTimer } = await setup();
    let seen: unknown;
    registry.registerJob({
      name: JOB.PAYOUT_SETTLE,
      queue: QUEUE.PAYMENTS,
      everyMs: 1_000,
      run: () => {
        seen = cls.getId();
        return Promise.resolve();
      },
    });

    await service.process(QUEUE.PAYMENTS, {
      id: 'repeat:payout',
      name: JOB.PAYOUT_SETTLE,
      data: {},
    } as Job);

    expect(seen).toBe('repeat:payout');
    expect(stopTimer).toHaveBeenCalledWith({ result: 'completed' });
  });
});
