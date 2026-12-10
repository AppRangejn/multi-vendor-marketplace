import { Injectable } from '@nestjs/common';
import {
  DISPUTE_ACTIVE_STATUSES,
  LEDGER_ENTRY_TYPE,
  type LedgerEntryType,
  SELLER_ORDER_STATUS,
} from '#common/constants/index.js';
import type { LedgerEntry, Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export const PAYOUT_ELIGIBLE_STATUSES = [
  SELLER_ORDER_STATUS.COMPLETED,
  SELLER_ORDER_STATUS.REFUNDED,
];

export const payoutEligible = (cutoff: Date): Prisma.LedgerEntryWhereInput => ({
  payoutId: null,
  type: { not: LEDGER_ENTRY_TYPE.PAYOUT },
  sellerOrder: {
    status: { in: PAYOUT_ELIGIBLE_STATUSES },
    completedAt: { lte: cutoff },
    disputes: { none: { status: { in: [...DISPUTE_ACTIVE_STATUSES] } } },
  },
});

export interface LedgerPage {
  limit: number;
  offset: number;
}

@Injectable()
export class LedgerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async append(
    entries: Prisma.LedgerEntryUncheckedCreateInput[],
    tx: PrismaTransactionClient,
  ): Promise<void> {
    const nonZero = entries.filter((entry) => entry.amount !== 0);
    if (nonZero.length > 0) await tx.ledgerEntry.createMany({ data: nonZero });
  }

  async totalsByType(
    sellerId: string,
  ): Promise<Partial<Record<LedgerEntryType, number>>> {
    const rows = await this.prisma.ledgerEntry.groupBy({
      by: ['type'],
      where: { sellerId },
      _sum: { amount: true },
    });
    return Object.fromEntries(
      rows.map((row) => [row.type, Number(row._sum.amount ?? 0)]),
    );
  }

  async sum(where: Prisma.LedgerEntryWhereInput): Promise<number> {
    const { _sum } = await this.prisma.ledgerEntry.aggregate({
      where,
      _sum: { amount: true },
    });
    return Number(_sum.amount ?? 0);
  }

  async list(
    sellerId: string,
    page: LedgerPage,
  ): Promise<{ items: LedgerEntry[]; total: number }> {
    const where = { sellerId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);
    return { items, total };
  }

  async sellersWithEligible(cutoff: Date): Promise<string[]> {
    const rows = await this.prisma.ledgerEntry.groupBy({
      by: ['sellerId'],
      where: payoutEligible(cutoff),
    });
    return rows.map((row) => row.sellerId);
  }

  findEligible(
    sellerId: string,
    cutoff: Date,
    tx: PrismaTransactionClient,
  ): Promise<LedgerEntry[]> {
    return tx.ledgerEntry.findMany({
      where: { sellerId, ...payoutEligible(cutoff) },
    });
  }

  async attachToPayout(
    ids: string[],
    payoutId: string,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.ledgerEntry.updateMany({
      where: { id: { in: ids }, payoutId: null },
      data: { payoutId },
    });
  }
}
