import { Injectable } from '@nestjs/common';
import {
  DISPUTE_ACTIVE_STATUSES,
  SELLER_ORDER_STATUS,
  type SellerOrderStatus,
} from '#common/constants/index.js';
import type { Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { Page } from './orders.repository.js';

export const SELLER_ORDER_DETAILS = {
  items: { orderBy: { id: 'asc' } },
  order: { select: { id: true, customerId: true, status: true } },
} satisfies Prisma.SellerOrderInclude;

export type SellerOrderWithDetails = Prisma.SellerOrderGetPayload<{
  include: typeof SELLER_ORDER_DETAILS;
}>;

@Injectable()
export class SellerOrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findOwned(
    id: string,
    sellerId: string,
    visible: readonly SellerOrderStatus[],
    tx: PrismaTransactionClient = this.prisma,
  ): Promise<SellerOrderWithDetails | null> {
    return tx.sellerOrder.findFirst({
      where: { id, sellerId, status: { in: [...visible] } },
      include: SELLER_ORDER_DETAILS,
    });
  }

  async list(
    where: Prisma.SellerOrderWhereInput,
    page: Page,
  ): Promise<{ items: SellerOrderWithDetails[]; total: number }> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sellerOrder.findMany({
        where,
        include: SELLER_ORDER_DETAILS,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.sellerOrder.count({ where }),
    ]);
    return { items, total };
  }

  async transitionIfCurrent(
    current: { id: string; status: SellerOrderStatus; version: number },
    data: Prisma.SellerOrderUncheckedUpdateManyInput,
    tx: PrismaTransactionClient,
  ): Promise<SellerOrderWithDetails | null> {
    const { count } = await tx.sellerOrder.updateMany({
      where: {
        id: current.id,
        status: current.status,
        version: current.version,
      },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 0) return null;
    return tx.sellerOrder.findUniqueOrThrow({
      where: { id: current.id },
      include: SELLER_ORDER_DETAILS,
    });
  }

  async transitionAllOfOrder(
    orderId: string,
    from: SellerOrderStatus,
    data: Prisma.SellerOrderUncheckedUpdateManyInput,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.sellerOrder.updateMany({
      where: { orderId, status: from },
      data: { ...data, version: { increment: 1 } },
    });
  }

  findAllOfOrder(
    orderId: string,
    tx: PrismaTransactionClient,
  ): Promise<SellerOrderWithDetails[]> {
    return tx.sellerOrder.findMany({
      where: { orderId },
      include: SELLER_ORDER_DETAILS,
      orderBy: { id: 'asc' },
    });
  }

  findById(
    id: string,
    tx: PrismaTransactionClient = this.prisma,
  ): Promise<SellerOrderWithDetails | null> {
    return tx.sellerOrder.findUnique({
      where: { id },
      include: SELLER_ORDER_DETAILS,
    });
  }

  reload(
    id: string,
    tx: PrismaTransactionClient,
  ): Promise<SellerOrderWithDetails> {
    return tx.sellerOrder.findUniqueOrThrow({
      where: { id },
      include: SELLER_ORDER_DETAILS,
    });
  }

  async applyRefundTotals(
    id: string,
    refundedAmount: number,
    commissionAmount: number,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.sellerOrder.update({
      where: { id },
      data: { refundedAmount, commissionAmount },
    });
  }

  async refundItem(
    itemId: string,
    quantity: number,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const [item] = await tx.$queryRaw<{ id: string }[]>`
      UPDATE seller_order_items
      SET refunded_quantity = refunded_quantity + ${quantity}
      WHERE id = ${itemId}::uuid AND refunded_quantity + ${quantity} <= quantity
      RETURNING id`;
    return !!item;
  }

  async findShippedBefore(cutoff: Date, limit: number): Promise<string[]> {
    const rows = await this.prisma.sellerOrder.findMany({
      where: {
        status: SELLER_ORDER_STATUS.SHIPPED,
        shippedAt: { lte: cutoff },
        disputes: { none: { status: { in: [...DISPUTE_ACTIVE_STATUSES] } } },
      },
      select: { id: true },
      orderBy: [{ shippedAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map((row) => row.id);
  }

  async statusesOf(
    orderId: string,
    tx: PrismaTransactionClient,
  ): Promise<SellerOrderStatus[]> {
    const rows = await tx.sellerOrder.findMany({
      where: { orderId },
      select: { status: true },
    });
    return rows.map((row) => row.status);
  }
}
