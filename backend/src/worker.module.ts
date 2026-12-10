import { Module } from '@nestjs/common';
import { InfrastructureModule } from '#infrastructure/infrastructure.module.js';
import { OutboxRelayModule } from '#infrastructure/outbox/outbox-relay.module.js';
import { OutboxModule } from '#infrastructure/outbox/outbox.module.js';
import { QueueWorkersModule } from '#infrastructure/queue/queue-workers.module.js';
import { QueueModule } from '#infrastructure/queue/queue.module.js';
import { AnalyticsWorkerModule } from '#modules/analytics/analytics.worker.module.js';
import { AuthWorkerModule } from '#modules/auth/auth.worker.module.js';
import { BiddingWorkerModule } from '#modules/bidding/bidding.worker.module.js';
import { CartWorkerModule } from '#modules/cart/cart.worker.module.js';
import { NotificationsWorkerModule } from '#modules/notifications/notifications.worker.module.js';
import { OrdersWorkerModule } from '#modules/orders/orders.worker.module.js';
import { PaymentsLedgerWorkerModule } from '#modules/payments-ledger/payments-ledger.worker.module.js';
import { ProductsWorkerModule } from '#modules/products/products.worker.module.js';
import { SearchSyncWorkerModule } from '#modules/search-sync/search-sync.worker.module.js';

@Module({
  imports: [
    InfrastructureModule,
    QueueModule,
    OutboxModule,
    OutboxRelayModule,
    QueueWorkersModule,
    AuthWorkerModule,
    ProductsWorkerModule,
    SearchSyncWorkerModule,
    CartWorkerModule,
    OrdersWorkerModule,
    PaymentsLedgerWorkerModule,
    BiddingWorkerModule,
    NotificationsWorkerModule,
    AnalyticsWorkerModule,
  ],
})
export class WorkerModule {}
