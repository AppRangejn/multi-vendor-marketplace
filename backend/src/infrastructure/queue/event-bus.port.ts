import type { QueueName } from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';

export interface EventBus {
  publish(queue: QueueName, event: DomainEvent): Promise<void>;
}
