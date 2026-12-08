import { Injectable } from '@nestjs/common';
import {
  EVENT_ROUTING,
  JOB_QUEUE,
  type DomainEventType,
  type QueueName,
} from '#common/constants/index.js';
import type { DomainEventHandler } from '#common/types/domain-event.interface.js';
import type { ScheduledJob } from '#common/types/scheduled-job.interface.js';

@Injectable()
export class EventHandlerRegistry {
  private readonly handlers = new Map<QueueName, DomainEventHandler[]>();
  private readonly jobs: ScheduledJob[] = [];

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

  registerJob(job: ScheduledJob): void {
    if (JOB_QUEUE[job.name] !== job.queue) {
      throw new Error(
        `Job "${job.name}" must run on queue "${JOB_QUEUE[job.name]}", not "${job.queue}"`,
      );
    }
    if (this.jobs.some((existing) => existing.name === job.name)) {
      throw new Error(`Duplicate scheduled job "${job.name}"`);
    }
    this.jobs.push(job);
  }

  queues(): QueueName[] {
    return [
      ...new Set([...this.handlers.keys(), ...this.jobs.map((j) => j.queue)]),
    ];
  }

  scheduledJobs(): readonly ScheduledJob[] {
    return this.jobs;
  }

  jobFor(queue: QueueName, name: string): ScheduledJob | undefined {
    return this.jobs.find((job) => job.queue === queue && job.name === name);
  }

  unconsumedRoutes(): { type: DomainEventType; queue: QueueName }[] {
    return (
      Object.entries(EVENT_ROUTING) as [DomainEventType, readonly QueueName[]][]
    ).flatMap(([type, queues]) =>
      queues
        .filter((queue) => this.handlersFor(queue, type).length === 0)
        .map((queue) => ({ type, queue })),
    );
  }

  handlersFor(queue: QueueName, type: DomainEventType): DomainEventHandler[] {
    return (this.handlers.get(queue) ?? []).filter((handler) =>
      handler.events.includes(type),
    );
  }
}
