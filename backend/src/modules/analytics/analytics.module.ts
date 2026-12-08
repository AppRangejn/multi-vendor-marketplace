import { Module } from '@nestjs/common';
import { BiddingModule } from '#modules/bidding/bidding.module.js';
import { AdminAnalyticsController } from './controllers/admin-analytics.controller.js';
import { SellerAnalyticsController } from './controllers/seller-analytics.controller.js';
import { AnalyticsRepository } from './repositories/analytics.repository.js';
import { AnalyticsExportService } from './services/analytics-export.service.js';
import { AnalyticsService } from './services/analytics.service.js';

@Module({
  imports: [BiddingModule],
  controllers: [AdminAnalyticsController, SellerAnalyticsController],
  providers: [AnalyticsRepository, AnalyticsService, AnalyticsExportService],
})
export class AnalyticsModule {}
