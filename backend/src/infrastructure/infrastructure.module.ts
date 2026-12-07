import { Module } from '@nestjs/common';
import { AppConfigModule } from '#config/app-config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { ObservabilityModule } from './observability/observability.module.js';
import { RedisModule } from './redis/redis.module.js';

@Module({
  imports: [AppConfigModule, ObservabilityModule, DatabaseModule, RedisModule],
})
export class InfrastructureModule {}
