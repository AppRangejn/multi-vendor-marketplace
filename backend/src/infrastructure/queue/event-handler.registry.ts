import { Injectable } from '@nestjs/common';
import {
  EVENT_ROUTING,
  type DomainEventType,
  type QueueName,
} from '#common/constants/index.js';
import type { DomainEventHandler } from '#common/types/domain-event.interface.js';

@Injectable()
export class EventHandlerRegistry {
  private readonly handlers = new Map<QueueName, DomainEventHandler[]>();

  register(handler: DomainEventHandler): void {
    for (const type of handler.events) {
      if (!EVENT_ROUTING[type].includes(handler.queue)) {
        throw new Error(
          `Handler "${handler.consumer}" listens to "${type}" on queue "${handler.queue}", but that event is not routed there`,
        );
      }
    }
    const existing = this.handlers.get(handler.queue) ?? [];
    if (existing.some((h) => h.consumer === handler.consumer)) {
      throw new Error(`Duplicate event consumer "${handler.consumer}"`);
    }
    this.handlers.set(handler.queue, [...existing, handler]);
  }

  queues(): QueueName[] {
    return [...this.handlers.keys()];
  }

  handlersFor(queue: QueueName, type: DomainEventType): DomainEventHandler[] {
    return (this.handlers.get(queue) ?? []).filter((handler) =>
      handler.events.includes(type),
    );
  }
}
