import { Injectable } from '@nestjs/common';
import {
  type AuctionStatus,
  SELLER_ORDER_CLOSED_STATUSES,
} from '#common/constants/index.js';
import type { Auction, Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export const AUCTION_DETAILS = {
  product: {
    include: { seller: { select: { userId: true, storeName: true } } },
  },
} satisfies Prisma.AuctionInclude;

export type AuctionWithProduct = Prisma.AuctionGetPayload<{
  include: typeof AUCTION_DETAILS;
}>;

export interface LockedAuction {
  auction: AuctionWithProduct;
  now: Date;
}

@Injectable()
export class AuctionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDetails(productId: string): Promise<AuctionWithProduct | null> {
    return this.prisma.auction.findUnique({
      where: { productId },
      include: AUCTION_DETAILS,
    });
  }

  async lock(
    productId: string,
    tx: PrismaTransactionClient,
  ): Promise<LockedAuction | null> {
    const [row] = await tx.$queryRaw<{ now: Date }[]>`
      SELECT clock_timestamp() AS now FROM auctions
      WHERE product_id = ${productId}::uuid
      FOR UPDATE`;
    if (!row) return null;
    const auction = await tx.auction.findUniqueOrThrow({
      where: { productId },
      include: AUCTION_DETAILS,
    });
    return { auction, now: row.now };
  }

  async databaseNow(tx: PrismaTransactionClient): Promise<Date> {
    const [row] = await tx.$queryRaw<
      { now: Date }[]
    >`SELECT clock_timestamp() AS now`;
    return row.now;
  }

  async lockDue(
    status: AuctionStatus,
    column: 'ends_at' | 'checkout_deadline',
    now: Date,
    limit: number,
    tx: PrismaTransactionClient,
  ): Promise<AuctionWithProduct[]> {
    const rows =
      column === 'ends_at'
        ? await tx.$queryRaw<{ product_id: string }[]>`
            SELECT product_id FROM auctions
            WHERE status = ${status}::"AuctionStatus" AND ends_at <= ${now}
            ORDER BY ends_at LIMIT ${limit}
            FOR UPDATE SKIP LOCKED`
        : await tx.$queryRaw<{ product_id: string }[]>`
            SELECT product_id FROM auctions
            WHERE status = ${status}::"AuctionStatus" AND checkout_deadline <= ${now}
            ORDER BY checkout_deadline LIMIT ${limit}
            FOR UPDATE SKIP LOCKED`;
    if (rows.length === 0) return [];
    return tx.auction.findMany({
      where: { productId: { in: rows.map((row) => row.product_id) } },
      include: AUCTION_DETAILS,
    });
  }

  update(
    productId: string,
    data: Prisma.AuctionUncheckedUpdateInput,
    tx: PrismaTransactionClient,
  ): Promise<Auction> {
    return tx.auction.update({
      where: { productId },
      data: { ...data, version: { increment: 1 } },
    });
  }

  async hasOpenWinOrder(
    productId: string,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const count = await tx.sellerOrderItem.count({
      where: {
        productId,
        isAuctionWin: true,
        refundedQuantity: 0,
        sellerOrder: { status: { notIn: [...SELLER_ORDER_CLOSED_STATUSES] } },
      },
    });
    return count > 0;
  }

  async listForSeller(
    sellerId: string,
    status: AuctionStatus | undefined,
    page: { limit: number; offset: number },
  ): Promise<{ items: AuctionWithProduct[]; total: number }> {
    const where: Prisma.AuctionWhereInput = {
      product: { sellerId, deletedAt: null },
      ...(status ? { status } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auction.findMany({
        where,
        include: AUCTION_DETAILS,
        orderBy: [{ endsAt: 'asc' }, { productId: 'asc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.auction.count({ where }),
    ]);
    return { items, total };
  }
}
