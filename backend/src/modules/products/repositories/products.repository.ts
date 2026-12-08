import { Injectable } from '@nestjs/common';
import {
  AUCTION_STATUS,
  PRODUCT_STATUS,
  type ProductStatus,
  SEARCH_SORT,
  SIMILAR_PRODUCTS_LIMIT,
} from '#common/constants/index.js';
import type {
  FacetDistribution,
  ProductSearchQuery,
} from '#infrastructure/search/search-engine.port.js';
import type { Prisma, Product } from '#generated/prisma/client.js';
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

const FALLBACK_ORDER: Readonly<
  Record<ProductSearchQuery['sort'], Prisma.ProductOrderByWithRelationInput[]>
> = {
  [SEARCH_SORT.RELEVANCE]: [{ createdAt: 'desc' }],
  [SEARCH_SORT.NEWEST]: [{ createdAt: 'desc' }],
  [SEARCH_SORT.PRICE_ASC]: [{ price: { sort: 'asc', nulls: 'last' } }],
  [SEARCH_SORT.PRICE_DESC]: [{ price: { sort: 'desc', nulls: 'last' } }],
  [SEARCH_SORT.RATING_DESC]: [{ ratingAvg: 'desc' }],
};

const priceRange = (query: ProductSearchQuery) =>
  query.minPrice === undefined && query.maxPrice === undefined
    ? undefined
    : { gte: query.minPrice, lte: query.maxPrice };

export function fallbackWhere(
  query: ProductSearchQuery,
): Prisma.ProductWhereInput {
  const range = priceRange(query);
  const and: Prisma.ProductWhereInput[] = [];
  if (query.q) {
    and.push({
      OR: [
        { title: { contains: query.q, mode: 'insensitive' } },
        { seller: { storeName: { contains: query.q, mode: 'insensitive' } } },
      ],
    });
  }
  if (range) {
    and.push({ OR: [{ price: range }, { auction: { currentPrice: range } }] });
  }
  return {
    ...LIVE,
    ...(query.categoryIds ? { categoryId: { in: query.categoryIds } } : {}),
    ...(query.sellerId ? { sellerId: query.sellerId } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.minRating !== undefined
      ? { ratingAvg: { gte: query.minRating } }
      : {}),
    ...(query.inStock === true ? { stock: { gt: 0 } } : {}),
    ...(query.inStock === false ? { stock: 0 } : {}),
    ...(and.length ? { AND: and } : {}),
  };
}

@Injectable()
export class ProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async recomputeRating(
    productId: string,
    tx: PrismaTransactionClient,
  ): Promise<Product | null> {
    const updated = await tx.$executeRaw`
      UPDATE products
      SET rating_avg = COALESCE(stats.average, 0),
          rating_count = stats.total,
          updated_at = now()
      FROM (
        SELECT ROUND(AVG(rating)::numeric, 2) AS average, COUNT(*)::int AS total
        FROM reviews
        WHERE product_id = ${productId}::uuid
      ) AS stats
      WHERE id = ${productId}::uuid`;
    return updated > 0
      ? tx.product.findUnique({ where: { id: productId } })
      : null;
  }

  async activateScheduledAuction(
    productId: string,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.auction.updateMany({
      where: { productId, status: AUCTION_STATUS.SCHEDULED },
      data: { status: AUCTION_STATUS.ACTIVE, version: { increment: 1 } },
    });
  }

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

  findManyByIds(ids: string[]): Promise<ProductWithDetails[]> {
    return this.prisma.product.findMany({
      where: { id: { in: ids } },
      include: PRODUCT_DETAILS,
    });
  }

  async findLiveByIds(ids: string[]): Promise<ProductWithDetails[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.product.findMany({
      where: { id: { in: ids }, ...LIVE },
      include: PRODUCT_DETAILS,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  findLiveBatch(
    afterId: string | null,
    take: number,
  ): Promise<ProductWithDetails[]> {
    return this.prisma.product.findMany({
      where: { ...LIVE, ...(afterId ? { id: { gt: afterId } } : {}) },
      include: PRODUCT_DETAILS,
      orderBy: { id: 'asc' },
      take,
    });
  }

  async findIdsChangedSince(since: Date): Promise<string[]> {
    const rows = await this.prisma.product.findMany({
      where: { updatedAt: { gte: since } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async findLiveIdsInCategories(categoryIds: string[]): Promise<string[]> {
    const rows = await this.prisma.product.findMany({
      where: { ...LIVE, categoryId: { in: categoryIds } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async searchFallback(query: ProductSearchQuery) {
    const where = fallbackWhere(query);
    const [items, total, byCategory, bySeller, byType, inStock] =
      await this.prisma.$transaction([
        this.prisma.product.findMany({
          where,
          include: PRODUCT_DETAILS,
          orderBy: [...FALLBACK_ORDER[query.sort], { id: 'asc' }],
          take: query.limit,
          skip: query.offset,
        }),
        this.prisma.product.count({ where }),
        this.prisma.product.groupBy({
          by: ['categoryId'],
          where,
          orderBy: { categoryId: 'asc' },
          _count: { _all: true },
        }),
        this.prisma.product.groupBy({
          by: ['sellerId'],
          where,
          orderBy: { sellerId: 'asc' },
          _count: { _all: true },
        }),
        this.prisma.product.groupBy({
          by: ['type'],
          where,
          orderBy: { type: 'asc' },
          _count: { _all: true },
        }),
        this.prisma.product.count({
          where: { AND: [where, { stock: { gt: 0 } }] },
        }),
      ]);

    const distribution = (groups: { key: string; count: number }[]) =>
      Object.fromEntries(groups.map((g) => [g.key, g.count]));

    const facets: FacetDistribution = {
      categoryId: distribution(
        byCategory.map((g) => ({ key: g.categoryId, count: g._count._all })),
      ),
      sellerId: distribution(
        bySeller.map((g) => ({ key: g.sellerId, count: g._count._all })),
      ),
      type: distribution(
        byType.map((g) => ({ key: g.type, count: g._count._all })),
      ),
      inStock: distribution(
        [
          { key: 'true', count: inStock },
          { key: 'false', count: total - inStock },
        ].filter((g) => g.count > 0),
      ),
    };
    return { items, total, facets };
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
