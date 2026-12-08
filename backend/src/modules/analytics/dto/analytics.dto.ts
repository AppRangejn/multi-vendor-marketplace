import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import {
  ANALYTICS_RULES,
  EXPORT_FORMAT,
  type ExportFormat,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class AnalyticsPeriodQueryDto {
  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Inclusive UTC day, defaults to 29 days before "to"',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Inclusive UTC day, defaults to today',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}

export class TopQueryDto extends AnalyticsPeriodQueryDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: ANALYTICS_RULES.MAX_TOP_LIMIT,
    default: ANALYTICS_RULES.TOP_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ANALYTICS_RULES.MAX_TOP_LIMIT)
  limit: number = ANALYTICS_RULES.TOP_LIMIT;
}

export class SellerRankingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}

export class SalesChartQueryDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: ANALYTICS_RULES.MAX_PERIOD_DAYS,
    default: ANALYTICS_RULES.CHART_DAYS,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ANALYTICS_RULES.MAX_PERIOD_DAYS)
  days: number = ANALYTICS_RULES.CHART_DAYS;
}

export class ExportQueryDto extends AnalyticsPeriodQueryDto {
  @ApiProperty({ enum: Object.values(EXPORT_FORMAT) })
  @IsIn(Object.values(EXPORT_FORMAT))
  format: ExportFormat;
}

export class PeriodDto {
  @ApiProperty({ example: '2026-11-01' }) from: string;
  @ApiProperty({ example: '2026-11-30' }) to: string;
}

export class SalesTotalsDto {
  @ApiProperty() ordersCount: number;
  @ApiProperty() unitsSold: number;
  @ApiProperty({ description: 'Minor units' }) grossAmount: number;
  @ApiProperty() refundedAmount: number;
  @ApiProperty({ description: 'gross - refunded' }) netAmount: number;
  @ApiProperty({ description: 'Platform commission' })
  commissionAmount: number;
}

export class FunnelDto {
  @ApiProperty() cartsCreated: number;
  @ApiProperty() ordersPlaced: number;
  @ApiProperty() ordersPaid: number;
  @ApiProperty({ description: 'ordersPaid / cartsCreated' })
  cartToOrderRate: number;
  @ApiProperty({ description: 'ordersPaid / ordersPlaced' })
  paymentSuccessRate: number;
}

export class PlatformSummaryDto {
  @ApiProperty({ type: PeriodDto }) period: PeriodDto;
  @ApiProperty({ type: SalesTotalsDto }) sales: SalesTotalsDto;
  @ApiProperty({ description: 'Sum of commissions, minor units' })
  platformRevenue: number;
  @ApiProperty({ type: FunnelDto }) funnel: FunnelDto;
}

export class SellerSalesDto extends SalesTotalsDto {
  @ApiProperty({ format: 'uuid' }) sellerId: string;
  @ApiProperty({ nullable: true, type: String }) storeName: string | null;
  @ApiProperty({ description: 'net - commission' }) sellerEarnings: number;
}

export class SellerRankingDto {
  @ApiProperty({ type: PeriodDto }) period: PeriodDto;
  @ApiProperty({ type: [SellerSalesDto] }) items: SellerSalesDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}

export class ProductSalesDto {
  @ApiProperty({ format: 'uuid' }) productId: string;
  @ApiProperty({ format: 'uuid' }) sellerId: string;
  @ApiProperty({ nullable: true, type: String }) title: string | null;
  @ApiProperty() unitsSold: number;
  @ApiProperty() grossAmount: number;
}

export class TopProductsDto {
  @ApiProperty({ type: PeriodDto }) period: PeriodDto;
  @ApiProperty({ type: [ProductSalesDto] }) items: ProductSalesDto[];
}

export class TopSellersDto {
  @ApiProperty({ type: PeriodDto }) period: PeriodDto;
  @ApiProperty({ type: [SellerSalesDto] }) items: SellerSalesDto[];
}

export class DailySalesDto extends SalesTotalsDto {
  @ApiProperty({ example: '2026-11-30' }) day: string;
}

export class ChartWindowDto {
  @ApiProperty({ type: PeriodDto }) period: PeriodDto;
  @ApiProperty({ type: [DailySalesDto] }) days: DailySalesDto[];
  @ApiProperty({ type: SalesTotalsDto }) totals: SalesTotalsDto;
}

export class SalesChangeDto {
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Percent vs previous period, null when previous is zero',
  })
  netAmount: number | null;
  @ApiProperty({ nullable: true, type: Number }) ordersCount: number | null;
  @ApiProperty({ nullable: true, type: Number })
  commissionAmount: number | null;
}

export class SalesChartDto {
  @ApiProperty({ type: ChartWindowDto }) current: ChartWindowDto;
  @ApiProperty({ type: ChartWindowDto }) previous: ChartWindowDto;
  @ApiProperty({ type: SalesChangeDto }) change: SalesChangeDto;
}

export class SellerAuctionSummaryDto {
  @ApiProperty({ format: 'uuid' }) productId: string;
  @ApiProperty() title: string;
  @ApiProperty() status: string;
  @ApiProperty() currentPrice: number;
  @ApiProperty() bidsCount: number;
  @ApiProperty({ nullable: true, type: String }) leadingBidderId: string | null;
  @ApiProperty() endsAt: Date;
}

export class SellerDashboardDto {
  @ApiProperty({ type: PeriodDto }) period: PeriodDto;
  @ApiProperty({ type: SalesTotalsDto }) sales: SalesTotalsDto;
  @ApiProperty({ description: 'net - commission' }) earnings: number;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    description: 'Seller orders by status, all time',
  })
  ordersByStatus: Record<string, number>;
  @ApiProperty({ type: [SellerAuctionSummaryDto] })
  activeAuctions: SellerAuctionSummaryDto[];
  @ApiProperty({ type: [ProductSalesDto] }) topProducts: ProductSalesDto[];
}

export class AnalyticsReportDto {
  @ApiProperty() generatedAt: string;
  @ApiProperty({ type: PlatformSummaryDto }) summary: PlatformSummaryDto;
  @ApiProperty({ type: [SellerSalesDto] }) sellers: SellerSalesDto[];
  @ApiProperty({ type: [ProductSalesDto] }) topProducts: ProductSalesDto[];
  @ApiProperty({ type: [DailySalesDto] }) daily: DailySalesDto[];
}
