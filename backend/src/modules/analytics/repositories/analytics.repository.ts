import { Injectable } from '@nestjs/common';
import { Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export interface Period {
  from: string;
  to: string;
}

export interface FunnelDelta {
  cartsCreated?: number;
  ordersPlaced?: number;
  ordersPaid?: number;
}

export interface SellerSalesDelta {
  ordersCount?: number;
  unitsSold?: number;
  grossAmount?: number;
  refundedAmount?: number;
  commissionAmount?: number;
}

export interface SalesTotals {
  ordersCount: number;
  unitsSold: number;
  grossAmount: number;
  refundedAmount: number;
  commissionAmount: number;
}

export interface FunnelTotals {
  cartsCreated: number;
  ordersPlaced: number;
  ordersPaid: number;
}

export interface SellerSalesRow extends SalesTotals {
  sellerId: string;
  storeName: string | null;
}

export interface ProductSalesRow {
  productId: string;
  sellerId: string;
  title: string | null;
  unitsSold: number;
  grossAmount: number;
}

export interface DailySalesRow extends SalesTotals {
  day: string;
}

type Numeric = number | bigint | null;

const num = (value: Numeric): number => Number(value ?? 0);

const sellerFilter = (sellerId?: string) =>
  sellerId ? Prisma.sql`AND seller_id = ${sellerId}::uuid` : Prisma.empty;

const SALES_SUMS = Prisma.sql`
  COALESCE(SUM(orders_count), 0)::bigint AS "ordersCount",
  COALESCE(SUM(units_sold), 0)::bigint AS "unitsSold",
  COALESCE(SUM(gross_amount), 0)::bigint AS "grossAmount",
  COALESCE(SUM(refunded_amount), 0)::bigint AS "refundedAmount",
  COALESCE(SUM(commission_amount), 0)::bigint AS "commissionAmount"`;

type RawSales = Record<keyof SalesTotals, Numeric>;

const toTotals = (row: RawSales | undefined): SalesTotals => ({
  ordersCount: num(row?.ordersCount ?? 0),
  unitsSold: num(row?.unitsSold ?? 0),
  grossAmount: num(row?.grossAmount ?? 0),
  refundedAmount: num(row?.refundedAmount ?? 0),
  commissionAmount: num(row?.commissionAmount ?? 0),
});

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async addFunnel(
    day: string,
    delta: FunnelDelta,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO analytics_daily_funnel (day, carts_created, orders_placed, orders_paid)
      VALUES (${day}::date, ${delta.cartsCreated ?? 0}, ${delta.ordersPlaced ?? 0}, ${delta.ordersPaid ?? 0})
      ON CONFLICT (day) DO UPDATE SET
        carts_created = analytics_daily_funnel.carts_created + EXCLUDED.carts_created,
        orders_placed = analytics_daily_funnel.orders_placed + EXCLUDED.orders_placed,
        orders_paid = analytics_daily_funnel.orders_paid + EXCLUDED.orders_paid`;
  }

  async addSellerSales(
    day: string,
    sellerId: string,
    delta: SellerSalesDelta,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO analytics_daily_seller_sales
        (day, seller_id, orders_count, units_sold, gross_amount, refunded_amount, commission_amount)
      VALUES (${day}::date, ${sellerId}::uuid, ${delta.ordersCount ?? 0}, ${delta.unitsSold ?? 0},
              ${delta.grossAmount ?? 0}, ${delta.refundedAmount ?? 0}, ${delta.commissionAmount ?? 0})
      ON CONFLICT (day, seller_id) DO UPDATE SET
        orders_count = analytics_daily_seller_sales.orders_count + EXCLUDED.orders_count,
        units_sold = analytics_daily_seller_sales.units_sold + EXCLUDED.units_sold,
        gross_amount = analytics_daily_seller_sales.gross_amount + EXCLUDED.gross_amount,
        refunded_amount = analytics_daily_seller_sales.refunded_amount + EXCLUDED.refunded_amount,
        commission_amount = analytics_daily_seller_sales.commission_amount + EXCLUDED.commission_amount`;
  }

  async addProductSales(
    day: string,
    productId: string,
    sellerId: string,
    delta: { unitsSold: number; grossAmount: number },
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO analytics_daily_product_sales (day, product_id, seller_id, units_sold, gross_amount)
      VALUES (${day}::date, ${productId}::uuid, ${sellerId}::uuid, ${delta.unitsSold}, ${delta.grossAmount})
      ON CONFLICT (day, product_id) DO UPDATE SET
        units_sold = analytics_daily_product_sales.units_sold + EXCLUDED.units_sold,
        gross_amount = analytics_daily_product_sales.gross_amount + EXCLUDED.gross_amount`;
  }

  async orderHasAuctionWin(
    orderId: string,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    const count = await tx.sellerOrderItem.count({
      where: { isAuctionWin: true, sellerOrder: { orderId } },
    });
    return count > 0;
  }

  async salesTotals(period: Period, sellerId?: string): Promise<SalesTotals> {
    const [row] = await this.prisma.$queryRaw<RawSales[]>`
      SELECT ${SALES_SUMS}
      FROM analytics_daily_seller_sales
      WHERE day BETWEEN ${period.from}::date AND ${period.to}::date ${sellerFilter(sellerId)}`;
    return toTotals(row);
  }

  async funnelTotals(period: Period): Promise<FunnelTotals> {
    const [row] = await this.prisma.$queryRaw<
      Record<keyof FunnelTotals, Numeric>[]
    >`
      SELECT COALESCE(SUM(carts_created), 0)::bigint AS "cartsCreated",
             COALESCE(SUM(orders_placed), 0)::bigint AS "ordersPlaced",
             COALESCE(SUM(orders_paid), 0)::bigint AS "ordersPaid"
      FROM analytics_daily_funnel
      WHERE day BETWEEN ${period.from}::date AND ${period.to}::date`;
    return {
      cartsCreated: num(row?.cartsCreated ?? 0),
      ordersPlaced: num(row?.ordersPlaced ?? 0),
      ordersPaid: num(row?.ordersPaid ?? 0),
    };
  }

  async sellerRanking(
    period: Period,
    page: { limit: number; offset: number },
  ): Promise<{ items: SellerSalesRow[]; total: number }> {
    const rows = await this.prisma.$queryRaw<
      (RawSales & { sellerId: string; storeName: string | null })[]
    >`
      SELECT s.seller_id AS "sellerId", p.store_name AS "storeName", ${SALES_SUMS}
      FROM analytics_daily_seller_sales s
      LEFT JOIN seller_profiles p ON p.user_id = s.seller_id
      WHERE s.day BETWEEN ${period.from}::date AND ${period.to}::date
      GROUP BY s.seller_id, p.store_name
      ORDER BY SUM(s.gross_amount - s.refunded_amount) DESC, s.seller_id
      LIMIT ${page.limit} OFFSET ${page.offset}`;
    const [count] = await this.prisma.$queryRaw<{ total: Numeric }[]>`
      SELECT COUNT(DISTINCT seller_id)::bigint AS total
      FROM analytics_daily_seller_sales
      WHERE day BETWEEN ${period.from}::date AND ${period.to}::date`;
    return {
      items: rows.map((row) => ({
        sellerId: row.sellerId,
        storeName: row.storeName,
        ...toTotals(row),
      })),
      total: num(count?.total ?? 0),
    };
  }

  async topProducts(
    period: Period,
    limit: number,
    sellerId?: string,
  ): Promise<ProductSalesRow[]> {
    const rows = await this.prisma.$queryRaw<
      {
        productId: string;
        sellerId: string;
        title: string | null;
        unitsSold: Numeric;
        grossAmount: Numeric;
      }[]
    >`
      SELECT s.product_id AS "productId", s.seller_id AS "sellerId", p.title,
             SUM(s.units_sold)::bigint AS "unitsSold",
             SUM(s.gross_amount)::bigint AS "grossAmount"
      FROM analytics_daily_product_sales s
      LEFT JOIN products p ON p.id = s.product_id
      WHERE s.day BETWEEN ${period.from}::date AND ${period.to}::date
        ${sellerId ? Prisma.sql`AND s.seller_id = ${sellerId}::uuid` : Prisma.empty}
      GROUP BY s.product_id, s.seller_id, p.title
      HAVING SUM(s.units_sold) > 0
      ORDER BY SUM(s.gross_amount) DESC, SUM(s.units_sold) DESC, s.product_id
      LIMIT ${limit}`;
    return rows.map((row) => ({
      productId: row.productId,
      sellerId: row.sellerId,
      title: row.title,
      unitsSold: num(row.unitsSold),
      grossAmount: num(row.grossAmount),
    }));
  }

  async dailySales(
    period: Period,
    sellerId?: string,
  ): Promise<DailySalesRow[]> {
    const rows = await this.prisma.$queryRaw<(RawSales & { day: string })[]>`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS day, ${SALES_SUMS}
      FROM generate_series(${period.from}::date, ${period.to}::date, interval '1 day') AS d(day)
      LEFT JOIN analytics_daily_seller_sales s
        ON s.day = d.day::date ${sellerFilter(sellerId)}
      GROUP BY d.day
      ORDER BY d.day`;
    return rows.map((row) => ({ day: row.day, ...toTotals(row) }));
  }

  async sellerOrderStatusCounts(
    sellerId: string,
  ): Promise<Record<string, number>> {
    const rows = await this.prisma.sellerOrder.groupBy({
      by: ['status'],
      where: { sellerId, status: { not: 'PENDING_PAYMENT' } },
      _count: { _all: true },
    });
    return Object.fromEntries(rows.map((row) => [row.status, row._count._all]));
  }
}
