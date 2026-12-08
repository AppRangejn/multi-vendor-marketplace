import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { AnalyticsProjectionHandler } from './handlers/analytics-projection.handler.js';
import { AnalyticsRepository } from './repositories/analytics.repository.js';
import { AnalyticsProjectionService } from './services/analytics-projection.service.js';

@Module({
  providers: [
    AnalyticsRepository,
    AnalyticsProjectionService,
    AnalyticsProjectionHandler,
  ],
})
export class AnalyticsWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly projection: AnalyticsProjectionHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.projection);
  }
}
