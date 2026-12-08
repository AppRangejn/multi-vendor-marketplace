import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import type { NewDomainEvent } from '#common/types/domain-event.interface.js';
import type { Prisma } from '#generated/prisma/client.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

@Injectable()
export class OutboxWriter {
  constructor(private readonly cls: ClsService) {}

  async append(
    tx: PrismaTransactionClient,
    events: NewDomainEvent | readonly NewDomainEvent[],
  ): Promise<void> {
    const list = Array.isArray(events) ? events : [events];
    if (list.length === 0) return;

    const correlationId = this.cls.isActive()
      ? (this.cls.getId() ?? null)
      : null;
    await tx.outboxEvent.createMany({
      data: list.map((event: NewDomainEvent) => ({
        eventType: event.type,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        aggregateVersion: event.aggregateVersion ?? 1,
        payload: event.payload as Prisma.InputJsonObject,
        correlationId,
      })),
    });
  }
}
