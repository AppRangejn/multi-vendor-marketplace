import { Injectable } from '@nestjs/common';
import { OUTBOX_DEFAULTS, type QueueName } from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import { withTimeout } from '#common/utils/with-timeout.js';
import type { EventBus } from './event-bus.port.js';
import { QueueRegistry } from './queue.registry.js';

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
