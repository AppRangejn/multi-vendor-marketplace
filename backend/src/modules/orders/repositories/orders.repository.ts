import { Injectable } from '@nestjs/common';
import {
  ORDER_STATUS,
  type OrderStatus,
  PAYMENT_STATUS,
  type PaymentStatus,
} from '#common/constants/index.js';
import type { Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export const ORDER_DETAILS = {
  sellerOrders: {
    include: {
      items: { orderBy: { id: 'asc' } },
      seller: { select: { userId: true, storeName: true } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{
  include: typeof ORDER_DETAILS;
}>;

export interface Page {
  limit: number;
  offset: number;
}

@Injectable()
export class OrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.OrderUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<OrderWithDetails> {
    return tx.order.create({ data, include: ORDER_DETAILS });
  }

  findById(
    id: string,
    tx: PrismaTransactionClient = this.prisma,
  ): Promise<OrderWithDetails | null> {
    return tx.order.findUnique({ where: { id }, include: ORDER_DETAILS });
  }

  findForCustomer(
    id: string,
    customerId: string,
  ): Promise<OrderWithDetails | null> {
    return this.prisma.order.findFirst({
      where: { id, customerId },
      include: ORDER_DETAILS,
    });
  }

  async list(
    where: Prisma.OrderWhereInput,
    page: Page,
  ): Promise<{ items: OrderWithDetails[]; total: number }> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: ORDER_DETAILS,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items, total };
  }

  findAwaitingPaymentOutcome(
    settledBefore: Date,
    limit: number,
  ): Promise<{ id: string; payment: { status: PaymentStatus } | null }[]> {
    return this.prisma.order.findMany({
      where: {
        status: ORDER_STATUS.PENDING_PAYMENT,
        payment: {
          status: { in: [PAYMENT_STATUS.CAPTURED, PAYMENT_STATUS.FAILED] },
          updatedAt: { lte: settledBefore },
        },
      },
      select: { id: true, payment: { select: { status: true } } },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  async lock(id: string, tx: PrismaTransactionClient): Promise<void> {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
  }

  async transitionIfStatus(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const { count } = await tx.order.updateMany({
      where: { id, status: from },
      data: { status: to, version: { increment: 1 } },
    });
    return count === 1;
  }

  async addRefunded(
    id: string,
    amount: number,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.order.update({
      where: { id },
      data: { refundedAmount: { increment: amount } },
    });
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    hasCancellations: boolean,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.order.update({
      where: { id },
      data: {
        status,
        ...(hasCancellations ? { hasCancellations: true } : {}),
        version: { increment: 1 },
      },
    });
  }
}
