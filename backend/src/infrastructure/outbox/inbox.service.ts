import { Injectable } from '@nestjs/common';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export type InboxOutcome = 'processed' | 'duplicate';

@Injectable()
export class InboxService {
  constructor(private readonly prisma: PrismaService) {}

  processOnce(
    consumer: string,
    event: Pick<DomainEvent, 'id'>,
    effect: (tx: PrismaTransactionClient) => Promise<void>,
  ): Promise<InboxOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.processedEvent.createMany({
        data: [{ consumer, eventId: event.id }],
        skipDuplicates: true,
      });
      if (count === 0) return 'duplicate';
      await effect(tx);
      return 'processed';
    });
  }
}
