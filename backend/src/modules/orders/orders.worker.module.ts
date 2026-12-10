import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { ProductEvents } from '#modules/products/services/product-events.js';
import { StockService } from '#modules/products/services/stock.service.js';
import { OrderPaymentHandler } from './handlers/order-payment.handler.js';
import { OrderPaymentReconcileJob } from './jobs/order-payment-reconcile.job.js';
import { SellerOrderAutoCompleteJob } from './jobs/seller-order-auto-complete.job.js';
import { OrdersRepository } from './repositories/orders.repository.js';
import { SellerOrdersRepository } from './repositories/seller-orders.repository.js';
import { OrderPaymentReconciler } from './services/order-payment-reconciler.service.js';
import { OrderPaymentService } from './services/order-payment.service.js';
import { SellerOrderCompletionService } from './services/seller-order-completion.service.js';

@Module({
  providers: [
    OrdersRepository,
    SellerOrdersRepository,
    ProductEvents,
    StockService,
    OrderPaymentService,
    OrderPaymentHandler,
    OrderPaymentReconciler,
    OrderPaymentReconcileJob,
    SellerOrderCompletionService,
    SellerOrderAutoCompleteJob,
  ],
  exports: [OrderPaymentReconciler],
})
export class OrdersWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly handler: OrderPaymentHandler,
    private readonly reconcile: OrderPaymentReconcileJob,
    private readonly autoComplete: SellerOrderAutoCompleteJob,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.handler);
    this.registry.registerJob(this.reconcile);
    this.registry.registerJob(this.autoComplete);
  }
}
