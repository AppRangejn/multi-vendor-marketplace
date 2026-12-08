import { Injectable } from '@nestjs/common';
import type { SellerApplicationStatus } from '#common/constants/index.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export interface ApplicationData {
  storeName: string;
  description: string | null;
}

export interface ReviewData {
  status: SellerApplicationStatus;
  reviewedById: string;
  rejectReason: string | null;
}

const withUser = {
  user: { select: { id: true, email: true, name: true } },
} as const;

@Injectable()
export class SellerProfilesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByUserId(userId: string, db: PrismaTransactionClient = this.prisma) {
    return db.sellerProfile.findUnique({ where: { userId } });
  }

  findApproved(userId: string) {
    return this.prisma.sellerProfile.findFirst({
      where: { userId, status: 'APPROVED' },
    });
  }

  create(userId: string, data: ApplicationData) {
    return this.prisma.sellerProfile.create({ data: { userId, ...data } });
  }

  async resubmit(userId: string, data: ApplicationData): Promise<boolean> {
    const { count } = await this.prisma.sellerProfile.updateMany({
      where: { userId, status: 'REJECTED' },
      data: {
        ...data,
        status: 'PENDING',
        rejectReason: null,
        reviewedById: null,
        reviewedAt: null,
      },
    });
    return count === 1;
  }

  async review(
    userId: string,
    data: ReviewData,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const { count } = await tx.sellerProfile.updateMany({
      where: { userId, status: 'PENDING' },
      data: { ...data, reviewedAt: new Date() },
    });
    return count === 1;
  }

  async list(
    filter: { status?: SellerApplicationStatus },
    page: { limit: number; offset: number },
  ) {
    const where = filter.status ? { status: filter.status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sellerProfile.findMany({
        where,
        include: withUser,
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.sellerProfile.count({ where }),
    ]);
    return { items, total };
  }
}
