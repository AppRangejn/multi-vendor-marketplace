import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { RealtimePublisherModule } from '#infrastructure/realtime/realtime-publisher.module.js';
import { RealtimePushHandler } from './handlers/realtime-push.handler.js';
import { NotificationsService } from './services/notifications.service.js';

@Module({
  imports: [RealtimePublisherModule],
  providers: [NotificationsService, RealtimePushHandler],
})
export class NotificationsWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly push: RealtimePushHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.push);
  }
}
