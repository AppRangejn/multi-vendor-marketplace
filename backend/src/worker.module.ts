import { Module } from '@nestjs/common';
import { InfrastructureModule } from '#infrastructure/infrastructure.module.js';
import { OutboxRelayModule } from '#infrastructure/outbox/outbox-relay.module.js';
import { OutboxModule } from '#infrastructure/outbox/outbox.module.js';
import { QueueWorkersModule } from '#infrastructure/queue/queue-workers.module.js';
import { QueueModule } from '#infrastructure/queue/queue.module.js';

@Module({
  imports: [
    InfrastructureModule,
    QueueModule,
    OutboxModule,
    OutboxRelayModule,
    QueueWorkersModule,
  ],
})
export class WorkerModule {}
