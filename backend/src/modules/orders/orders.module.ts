import { Module } from '@nestjs/common';
import { CartModule } from '#modules/cart/cart.module.js';
import { PaymentsLedgerModule } from '#modules/payments-ledger/payments-ledger.module.js';
import { ProductsModule } from '#modules/products/products.module.js';
import { AdminOrdersController } from './controllers/admin-orders.controller.js';
import { CheckoutController } from './controllers/checkout.controller.js';
import { OrdersController } from './controllers/orders.controller.js';
import { SellerOrdersController } from './controllers/seller-orders.controller.js';
import { OrdersRepository } from './repositories/orders.repository.js';
import { SellerOrdersRepository } from './repositories/seller-orders.repository.js';
import { CheckoutService } from './services/checkout.service.js';
import { OrderPlacementService } from './services/order-placement.service.js';
import { OrdersService } from './services/orders.service.js';
import { RefundsService } from './services/refunds.service.js';
import { SellerOrderCompletionService } from './services/seller-order-completion.service.js';
import { SellerOrdersService } from './services/seller-orders.service.js';

@Module({
  imports: [CartModule, ProductsModule, PaymentsLedgerModule],
  controllers: [
    CheckoutController,
    OrdersController,
    SellerOrdersController,
    AdminOrdersController,
  ],
  providers: [
    OrdersRepository,
    SellerOrdersRepository,
    OrderPlacementService,
    CheckoutService,
    OrdersService,
    RefundsService,
    SellerOrdersService,
    SellerOrderCompletionService,
  ],
  exports: [
    OrderPlacementService,
    RefundsService,
    OrdersRepository,
    SellerOrdersRepository,
  ],
})
export class OrdersModule {}
