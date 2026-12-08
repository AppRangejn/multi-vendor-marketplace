import { Injectable } from '@nestjs/common';
import { ADVISORY_LOCK, type DisputeStatus } from '#common/constants/index.js';
import type { Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { DisputeWithOrder } from '../dto/dispute.dto.js';

const WITH_ORDER = {
  sellerOrder: { select: { orderId: true, sellerId: true } },
} satisfies Prisma.DisputeInclude;

@Injectable()
export class DisputesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async lockSellerPayouts(
    sellerId: string,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK.SELLER_PAYOUT}::int, hashtext(${sellerId}))`;
  }

  async isPaidOut(
    sellerOrderId: string,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const paid = await tx.ledgerEntry.count({
      where: { sellerOrderId, payoutId: { not: null } },
    });
    return paid > 0;
  }

  create(
    data: Prisma.DisputeUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<DisputeWithOrder> {
    return tx.dispute.create({ data, include: WITH_ORDER });
  }

  findOne(
    where: Prisma.DisputeWhereInput,
    tx: PrismaTransactionClient = this.prisma,
  ): Promise<DisputeWithOrder | null> {
    return tx.dispute.findFirst({ where, include: WITH_ORDER });
  }

  async lock(id: string, tx: PrismaTransactionClient): Promise<boolean> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM disputes WHERE id = ${id}::uuid FOR UPDATE`;
    return rows.length > 0;
  }

  async transition(
    id: string,
    from: readonly DisputeStatus[],
    data: Prisma.DisputeUncheckedUpdateManyInput,
    tx: PrismaTransactionClient,
  ): Promise<DisputeWithOrder | null> {
    const { count } = await tx.dispute.updateMany({
      where: { id, status: { in: [...from] } },
      data,
    });
    return count === 0 ? null : this.findOne({ id }, tx);
  }

  async list(
    where: Prisma.DisputeWhereInput,
    page: { limit: number; offset: number },
  ): Promise<{ items: DisputeWithOrder[]; total: number }> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.dispute.findMany({
        where,
        include: WITH_ORDER,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.dispute.count({ where }),
    ]);
    return { items, total };
  }
}
