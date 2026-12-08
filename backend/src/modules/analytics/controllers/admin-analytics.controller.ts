import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CACHE_CONTROL_NO_STORE,
  EXPORT_CONTENT_TYPE,
  HEADER,
  ROLE,
} from '#common/constants/index.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import {
  AnalyticsPeriodQueryDto,
  AnalyticsReportDto,
  ExportQueryDto,
  PlatformSummaryDto,
  SalesChartDto,
  SalesChartQueryDto,
  SellerRankingDto,
  SellerRankingQueryDto,
  TopProductsDto,
  TopQueryDto,
  TopSellersDto,
} from '../dto/analytics.dto.js';
import { AnalyticsExportService } from '../services/analytics-export.service.js';
import { AnalyticsService } from '../services/analytics.service.js';

@ApiTags('admin / analytics')
@ApiBearerAuth()
@ApiUnprocessableEntityResponse({
  type: ApiErrorResponseDto,
  description: 'INVALID_PERIOD',
})
@Roles(ROLE.ADMIN)
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly exporter: AnalyticsExportService,
  ) {}

  @Get('summary')
  @ApiOkResponse({ type: PlatformSummaryDto })
  summary(
    @Query() query: AnalyticsPeriodQueryDto,
  ): Promise<PlatformSummaryDto> {
    return this.analytics.summary(query);
  }

  @Get('sellers')
  @ApiOkResponse({ type: SellerRankingDto })
  sellers(@Query() query: SellerRankingQueryDto): Promise<SellerRankingDto> {
    return this.analytics.sellers(query);
  }

  @Get('top-sellers')
  @ApiOkResponse({ type: TopSellersDto })
  topSellers(@Query() query: TopQueryDto): Promise<TopSellersDto> {
    return this.analytics.topSellers(query);
  }

  @Get('top-products')
  @ApiOkResponse({ type: TopProductsDto })
  topProducts(@Query() query: TopQueryDto): Promise<TopProductsDto> {
    return this.analytics.topProducts(query);
  }

  @Get('sales-chart')
  @ApiOkResponse({ type: SalesChartDto })
  salesChart(@Query() query: SalesChartQueryDto): Promise<SalesChartDto> {
    return this.analytics.salesChart(query.days);
  }

  @Get('export')
  @Header(HEADER.CACHE_CONTROL, CACHE_CONTROL_NO_STORE)
  @ApiProduces(EXPORT_CONTENT_TYPE.csv, EXPORT_CONTENT_TYPE.json)
  @ApiOkResponse({
    type: AnalyticsReportDto,
    description:
      'Full report as JSON, or as one CSV table with a section column',
  })
  async export(
    @Query() query: ExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const file = await this.exporter.export(query, query.format);
    res.setHeader(HEADER.CONTENT_TYPE, EXPORT_CONTENT_TYPE[file.format]);
    res.setHeader(
      HEADER.CONTENT_DISPOSITION,
      `attachment; filename="${file.filename}"`,
    );
    return file.body;
  }
}
