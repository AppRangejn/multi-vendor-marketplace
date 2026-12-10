import { Module } from '@nestjs/common';
import { AppConfigModule } from '#config/app-config.module.js';
import { CacheModule } from './cache/cache.module.js';
import { DatabaseModule } from './database/database.module.js';
import { IdempotencyModule } from './idempotency/idempotency.module.js';
import { MailerModule } from './mailer/mailer.module.js';
import { PaymentGatewayModule } from './payment-gateway/payment-gateway.module.js';
import { ObservabilityModule } from './observability/observability.module.js';
import { RedisModule } from './redis/redis.module.js';
import { SearchModule } from './search/search.module.js';

@Module({
  imports: [
    AppConfigModule,
    ObservabilityModule,
    DatabaseModule,
    IdempotencyModule,
    RedisModule,
    CacheModule,
    SearchModule,
    PaymentGatewayModule,
    MailerModule,
  ],
})
export class InfrastructureModule {}
