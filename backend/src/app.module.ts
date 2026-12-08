import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { AllExceptionsFilter } from '#common/filters/all-exceptions.filter.js';
import { RolesGuard } from '#common/guards/roles.guard.js';
import { createValidationPipe } from '#common/pipes/validation.pipe.js';
import { HealthModule } from '#infrastructure/health/health.module.js';
import { InfrastructureModule } from '#infrastructure/infrastructure.module.js';
import { OutboxModule } from '#infrastructure/outbox/outbox.module.js';
import { AppThrottlerGuard } from '#infrastructure/rate-limit/app-throttler.guard.js';
import { RateLimitModule } from '#infrastructure/rate-limit/rate-limit.module.js';
import { AnalyticsModule } from '#modules/analytics/analytics.module.js';
import { AuthModule } from '#modules/auth/auth.module.js';
import { JwtAuthGuard } from '#modules/auth/guards/jwt-auth.guard.js';
import { BiddingModule } from '#modules/bidding/bidding.module.js';
import { CartModule } from '#modules/cart/cart.module.js';
import { CategoriesModule } from '#modules/categories/categories.module.js';
import { DisputesModule } from '#modules/disputes/disputes.module.js';
import { NotificationsModule } from '#modules/notifications/notifications.module.js';
import { OrdersModule } from '#modules/orders/orders.module.js';
import { ProductsModule } from '#modules/products/products.module.js';
import { ReviewsModule } from '#modules/reviews/reviews.module.js';
import { SearchSyncModule } from '#modules/search-sync/search-sync.module.js';
import { SellersModule } from '#modules/sellers/sellers.module.js';
import { UsersModule } from '#modules/users/users.module.js';

@Module({
  imports: [
    InfrastructureModule,
    OutboxModule,
    RateLimitModule,
    HealthModule,
    UsersModule,
    AuthModule,
    SellersModule,
    CategoriesModule,
    ProductsModule,
    SearchSyncModule,
    CartModule,
    OrdersModule,
    BiddingModule,
    ReviewsModule,
    DisputesModule,
    NotificationsModule,
    AnalyticsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class AppModule {}
