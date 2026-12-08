import { Injectable } from '@nestjs/common';
import { ADVISORY_LOCK } from '#common/constants/index.js';
import type { Category } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export interface CategoryData {
  name: string;
  slug: string;
  parentId: string | null;
}

@Injectable()
export class CategoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(db: PrismaTransactionClient = this.prisma): Promise<Category[]> {
    return db.category.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });
  }

  findBySlug(slug: string) {
    return this.prisma.category.findUnique({ where: { slug } });
  }

  async lockTree(tx: PrismaTransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK.CATEGORY_TREE})`;
  }

  create(data: CategoryData, tx: PrismaTransactionClient): Promise<Category> {
    return tx.category.create({ data });
  }

  update(
    id: string,
    data: Partial<CategoryData>,
    tx: PrismaTransactionClient,
  ): Promise<Category> {
    return tx.category.update({ where: { id }, data });
  }

  async delete(id: string, tx: PrismaTransactionClient): Promise<void> {
    await tx.category.delete({ where: { id } });
  }

  countProducts(id: string, tx: PrismaTransactionClient): Promise<number> {
    return tx.product.count({ where: { categoryId: id } });
  }
}
