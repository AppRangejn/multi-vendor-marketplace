import { Injectable } from '@nestjs/common';
import { ADVISORY_LOCK } from '#common/constants/index.js';
import type { Payout, Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { LedgerPage } from './ledger.repository.js';

@Injectable()
export class PayoutsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async lockSeller(sellerId: string, tx: PrismaTransactionClient) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK.SELLER_PAYOUT}::int, hashtext(${sellerId}))`;
  }

  create(
    data: Prisma.PayoutUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<Payout> {
    return tx.payout.create({ data });
  }

  async list(
    sellerId: string,
    page: LedgerPage,
  ): Promise<{ items: Payout[]; total: number }> {
    const where = { sellerId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payout.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.payout.count({ where }),
    ]);
    return { items, total };
  }
}
