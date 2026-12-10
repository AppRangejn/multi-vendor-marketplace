import { Injectable } from '@nestjs/common';
import { PAYMENT_STATUS } from '#common/constants/index.js';
import type { Payment, Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

@Injectable()
export class PaymentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.PaymentUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<Payment> {
    return tx.payment.create({ data });
  }

  findByOrder(orderId: string): Promise<Payment | null> {
    return this.prisma.payment.findUnique({ where: { orderId } });
  }

  async settleIfPending(
    id: string,
    data: Prisma.PaymentUncheckedUpdateManyInput,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const { count } = await tx.payment.updateMany({
      where: { id, status: PAYMENT_STATUS.PENDING },
      data,
    });
    return count === 1;
  }

  async recordLateCapture(id: string, providerRef: string): Promise<void> {
    await this.prisma.payment.updateMany({
      where: { id, status: PAYMENT_STATUS.FAILED, providerRef: null },
      data: { providerRef },
    });
  }

  findStalePending(cutoff: Date, limit: number): Promise<Payment[]> {
    return this.prisma.payment.findMany({
      where: { status: PAYMENT_STATUS.PENDING, createdAt: { lt: cutoff } },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }
}
