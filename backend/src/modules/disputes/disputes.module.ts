import { Module } from '@nestjs/common';
import { OrdersModule } from '#modules/orders/orders.module.js';
import { AdminDisputesController } from './controllers/admin-disputes.controller.js';
import { DisputesController } from './controllers/disputes.controller.js';
import { SellerDisputesController } from './controllers/seller-disputes.controller.js';
import { DisputesRepository } from './repositories/disputes.repository.js';
import { DisputesService } from './services/disputes.service.js';

@Module({
  imports: [OrdersModule],
  controllers: [
    DisputesController,
    SellerDisputesController,
    AdminDisputesController,
  ],
  providers: [DisputesRepository, DisputesService],
})
export class DisputesModule {}
