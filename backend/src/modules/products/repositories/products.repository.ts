import { Injectable } from '@nestjs/common';
import {
  PRODUCT_STATUS,
  type ProductStatus,
  SIMILAR_PRODUCTS_LIMIT,
} from '#common/constants/index.js';
import type { Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export const PRODUCT_DETAILS = {
  auction: true,
  seller: { select: { userId: true, storeName: true } },
  category: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.ProductInclude;

export type ProductWithDetails = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_DETAILS;
}>;

export interface Page {
  limit: number;
  offset: number;
}

const LIVE = { status: PRODUCT_STATUS.ACTIVE, deletedAt: null } as const;

@Injectable()
export class ProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(
    id: string,
    db: PrismaTransactionClient = this.prisma,
  ): Promise<ProductWithDetails | null> {
    return db.product.findFirst({
      where: { id, deletedAt: null },
      include: PRODUCT_DETAILS,
    });
  }

  findOwned(
    id: string,
    sellerId: string,
    db: PrismaTransactionClient = this.prisma,
  ): Promise<ProductWithDetails | null> {
    return db.product.findFirst({
      where: { id, sellerId, deletedAt: null },
      include: PRODUCT_DETAILS,
    });
  }

  findLive(id: string): Promise<ProductWithDetails | null> {
    return this.prisma.product.findFirst({
      where: { id, ...LIVE },
      include: PRODUCT_DETAILS,
    });
  }

  findSimilar(product: { id: string; categoryId: string }) {
    return this.prisma.product.findMany({
      where: {
        ...LIVE,
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      include: PRODUCT_DETAILS,
      orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      take: SIMILAR_PRODUCTS_LIMIT,
    });
  }

  async list(
    where: Prisma.ProductWhereInput,
    page: Page,
    order: 'asc' | 'desc',
  ) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: { ...where, deletedAt: null },
        include: PRODUCT_DETAILS,
        orderBy: [{ updatedAt: order }, { id: order }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.product.count({ where: { ...where, deletedAt: null } }),
    ]);
    return { items, total };
  }

  create(
    data: Prisma.ProductUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<ProductWithDetails> {
    return tx.product.create({ data, include: PRODUCT_DETAILS });
  }

  async updateIfVersion(
    id: string,
    expectedVersion: number,
    allowedStatuses: readonly ProductStatus[],
    data: Prisma.ProductUncheckedUpdateManyInput,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const { count } = await tx.product.updateMany({
      where: {
        id,
        version: expectedVersion,
        status: { in: [...allowedStatuses] },
        deletedAt: null,
      },
      data: { ...data, version: { increment: 1 } },
    });
    return count === 1;
  }

  async updateAuction(
    productId: string,
    data: Prisma.AuctionUncheckedUpdateInput,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.auction.update({ where: { productId }, data });
  }
}
