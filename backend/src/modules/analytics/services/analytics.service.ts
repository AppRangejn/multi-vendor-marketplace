import { Injectable } from '@nestjs/common';
import { AUCTION_STATUS } from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import { AuctionsService } from '#modules/bidding/services/auctions.service.js';
import type {
  AnalyticsPeriodQueryDto,
  ChartWindowDto,
  PlatformSummaryDto,
  SalesChartDto,
  SellerDashboardDto,
  SellerRankingDto,
  SellerRankingQueryDto,
  SellerSalesDto,
  TopProductsDto,
  TopQueryDto,
  TopSellersDto,
} from '../dto/analytics.dto.js';
import {
  AnalyticsRepository,
  type Period,
  type SellerSalesRow,
} from '../repositories/analytics.repository.js';
import {
  percentChange,
  ratio,
  resolvePeriod,
  trailingWindows,
  withNet,
} from './analytics-math.js';

const DASHBOARD_AUCTIONS_LIMIT = 20;

const sellerSales = (row: SellerSalesRow): SellerSalesDto => {
  const totals = withNet(row);
  return {
    ...totals,
    sellerEarnings: totals.netAmount - totals.commissionAmount,
  };
};

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly analytics: AnalyticsRepository,
    private readonly auctions: AuctionsService,
  ) {}

  async summary(query: AnalyticsPeriodQueryDto): Promise<PlatformSummaryDto> {
    const period = resolvePeriod(query);
    const [sales, funnel] = await Promise.all([
      this.analytics.salesTotals(period),
      this.analytics.funnelTotals(period),
    ]);
    return {
      period,
      sales: withNet(sales),
      platformRevenue: sales.commissionAmount,
      funnel: {
        ...funnel,
        cartToOrderRate: ratio(funnel.ordersPaid, funnel.cartsCreated),
        paymentSuccessRate: ratio(funnel.ordersPaid, funnel.ordersPlaced),
      },
    };
  }

  async sellers(query: SellerRankingQueryDto): Promise<SellerRankingDto> {
    const period = resolvePeriod(query);
    const { items, total } = await this.analytics.sellerRanking(period, query);
    return { period, ...paginate(items.map(sellerSales), total, query) };
  }

  async topSellers(query: TopQueryDto): Promise<TopSellersDto> {
    const period = resolvePeriod(query);
    const { items } = await this.analytics.sellerRanking(period, {
      limit: query.limit,
      offset: 0,
    });
    return { period, items: items.map(sellerSales) };
  }

  async topProducts(
    query: TopQueryDto,
    sellerId?: string,
  ): Promise<TopProductsDto> {
    const period = resolvePeriod(query);
    return {
      period,
      items: await this.analytics.topProducts(period, query.limit, sellerId),
    };
  }

  async salesChart(days: number, sellerId?: string): Promise<SalesChartDto> {
    const windows = trailingWindows(days);
    const [current, previous] = await Promise.all([
      this.window(windows.current, sellerId),
      this.window(windows.previous, sellerId),
    ]);
    return {
      current,
      previous,
      change: {
        netAmount: percentChange(
          current.totals.netAmount,
          previous.totals.netAmount,
        ),
        ordersCount: percentChange(
          current.totals.ordersCount,
          previous.totals.ordersCount,
        ),
        commissionAmount: percentChange(
          current.totals.commissionAmount,
          previous.totals.commissionAmount,
        ),
      },
    };
  }

  async sellerDashboard(
    sellerId: string,
    query: AnalyticsPeriodQueryDto,
  ): Promise<SellerDashboardDto> {
    const period = resolvePeriod(query);
    const [sales, ordersByStatus, auctions, topProducts] = await Promise.all([
      this.analytics.salesTotals(period, sellerId),
      this.analytics.sellerOrderStatusCounts(sellerId),
      this.auctions.listForSeller(sellerId, {
        status: AUCTION_STATUS.ACTIVE,
        limit: DASHBOARD_AUCTIONS_LIMIT,
        offset: 0,
      }),
      this.analytics.topProducts(period, 5, sellerId),
    ]);
    const totals = withNet(sales);
    return {
      period,
      sales: totals,
      earnings: totals.netAmount - totals.commissionAmount,
      ordersByStatus,
      activeAuctions: auctions.items.map((auction) => ({
        productId: auction.productId,
        title: auction.title,
        status: auction.status,
        currentPrice: auction.currentPrice,
        bidsCount: auction.bidsCount,
        leadingBidderId: auction.leadingBidderId,
        endsAt: auction.endsAt,
      })),
      topProducts,
    };
  }

  async allSellers(period: Period): Promise<SellerSalesDto[]> {
    const result: SellerSalesDto[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { items } = await this.analytics.sellerRanking(period, {
        limit: pageSize,
        offset,
      });
      result.push(...items.map(sellerSales));
      if (items.length < pageSize) return result;
    }
  }

  private async window(
    period: Period,
    sellerId?: string,
  ): Promise<ChartWindowDto> {
    const [days, totals] = await Promise.all([
      this.analytics.dailySales(period, sellerId),
      this.analytics.salesTotals(period, sellerId),
    ]);
    return {
      period,
      days: days.map((day) => withNet(day)),
      totals: withNet(totals),
    };
  }
}
