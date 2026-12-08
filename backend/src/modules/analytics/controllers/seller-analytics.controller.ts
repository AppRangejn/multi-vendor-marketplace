import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  AnalyticsPeriodQueryDto,
  SalesChartDto,
  SalesChartQueryDto,
  SellerDashboardDto,
  TopProductsDto,
  TopQueryDto,
} from '../dto/analytics.dto.js';
import { AnalyticsService } from '../services/analytics.service.js';

@ApiTags('seller / analytics')
@ApiBearerAuth()
@Roles(ROLE.SELLER)
@Controller('seller/analytics')
export class SellerAnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('dashboard')
  @ApiOkResponse({ type: SellerDashboardDto })
  dashboard(
    @CurrentUser() user: AuthUser,
    @Query() query: AnalyticsPeriodQueryDto,
  ): Promise<SellerDashboardDto> {
    return this.analytics.sellerDashboard(user.id, query);
  }

  @Get('sales-chart')
  @ApiOkResponse({ type: SalesChartDto })
  salesChart(
    @CurrentUser() user: AuthUser,
    @Query() query: SalesChartQueryDto,
  ): Promise<SalesChartDto> {
    return this.analytics.salesChart(query.days, user.id);
  }

  @Get('top-products')
  @ApiOkResponse({ type: TopProductsDto })
  topProducts(
    @CurrentUser() user: AuthUser,
    @Query() query: TopQueryDto,
  ): Promise<TopProductsDto> {
    return this.analytics.topProducts(query, user.id);
  }
}
