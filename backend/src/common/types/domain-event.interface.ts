import type {
  AggregateType,
  DomainEventType,
  QueueName,
} from '#common/constants/index.js';

export type EventPayload = Record<string, unknown>;

export interface DomainEvent<TPayload extends EventPayload = EventPayload> {
  id: string;
  type: DomainEventType;
  aggregateType: AggregateType;
  aggregateId: string;
  aggregateVersion: number;
  payload: TPayload;
  correlationId: string | null;
  occurredAt: string;
}

export interface NewDomainEvent<TPayload extends EventPayload = EventPayload> {
  type: DomainEventType;
  aggregateType: AggregateType;
  aggregateId: string;
  aggregateVersion?: number;
  payload: TPayload;
}

export interface DomainEventHandler<
  TPayload extends EventPayload = EventPayload,
> {
  readonly consumer: string;
  readonly queue: QueueName;
  readonly events: readonly DomainEventType[];
  handle(event: DomainEvent<TPayload>): Promise<void>;
}
