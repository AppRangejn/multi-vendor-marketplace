import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { ProductEvents } from '#modules/products/services/product-events.js';
import { StockService } from '#modules/products/services/stock.service.js';
import { OrderPaymentHandler } from './handlers/order-payment.handler.js';
import { OrdersRepository } from './repositories/orders.repository.js';
import { SellerOrdersRepository } from './repositories/seller-orders.repository.js';
import { OrderPaymentService } from './services/order-payment.service.js';

@Module({
  providers: [
    OrdersRepository,
    SellerOrdersRepository,
    ProductEvents,
    StockService,
    OrderPaymentService,
    OrderPaymentHandler,
  ],
})
export class OrdersWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly handler: OrderPaymentHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.handler);
  }
}
