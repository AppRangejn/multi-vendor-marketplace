import { Injectable } from '@nestjs/common';
import { SELLER_ORDER_STATUS } from '#common/constants/index.js';
import type { Prisma, SellerOrderItem } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

const WITH_AUTHOR = {
  author: { select: { name: true } },
} satisfies Prisma.ReviewInclude;

export type ReviewWithAuthor = Prisma.ReviewGetPayload<{
  include: typeof WITH_AUTHOR;
}>;

@Injectable()
export class ReviewsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findReviewableItem(
    authorId: string,
    productId: string,
    tx: PrismaTransactionClient,
  ): Promise<SellerOrderItem | undefined> {
    const items = await tx.sellerOrderItem.findMany({
      where: {
        productId,
        sellerOrder: {
          status: SELLER_ORDER_STATUS.COMPLETED,
          order: { customerId: authorId },
        },
      },
      orderBy: { id: 'desc' },
    });
    return items.find((item) => item.refundedQuantity < item.quantity);
  }

  create(
    data: Prisma.ReviewUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<ReviewWithAuthor> {
    return tx.review.create({ data, include: WITH_AUTHOR });
  }

  async listForProduct(
    productId: string,
    page: { limit: number; offset: number },
  ): Promise<{ items: ReviewWithAuthor[]; total: number }> {
    const where = { productId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        include: WITH_AUTHOR,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.review.count({ where }),
    ]);
    return { items, total };
  }
}
