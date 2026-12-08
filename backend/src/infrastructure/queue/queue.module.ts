import { Global, Module } from '@nestjs/common';
import { DI_TOKEN } from '#common/constants/index.js';
import { BullMqEventBus } from './bullmq-event-bus.js';
import { EventHandlerRegistry } from './event-handler.registry.js';
import { QueueRegistry } from './queue.registry.js';

@Global()
@Module({
  providers: [
    QueueRegistry,
    EventHandlerRegistry,
    { provide: DI_TOKEN.EVENT_BUS, useClass: BullMqEventBus },
  ],
  exports: [QueueRegistry, EventHandlerRegistry, DI_TOKEN.EVENT_BUS],
})
export class QueueModule {}
