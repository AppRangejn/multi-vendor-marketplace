import { Injectable } from '@nestjs/common';
import { OUTBOX_DEFAULTS, type QueueName } from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import type { EventBus } from './event-bus.port.js';
import { QueueRegistry } from './queue.registry.js';

const withTimeout = <T>(promise: Promise<T>, ms: number, label: string) => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

@Injectable()
export class BullMqEventBus implements EventBus {
  constructor(private readonly queues: QueueRegistry) {}

  async publish(queue: QueueName, event: DomainEvent): Promise<void> {
    await withTimeout(
      this.queues.get(queue).add(event.type, event, { jobId: event.id }),
      OUTBOX_DEFAULTS.PUBLISH_TIMEOUT_MS,
      `Publishing ${event.type} to ${queue}`,
    );
  }
}
