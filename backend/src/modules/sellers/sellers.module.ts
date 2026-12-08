import { Module } from '@nestjs/common';
import { AdminSellersController } from './controllers/admin-sellers.controller.js';
import { SellersController } from './controllers/sellers.controller.js';
import { SellerProfilesRepository } from './repositories/seller-profiles.repository.js';
import { SellersService } from './services/sellers.service.js';

@Module({
  controllers: [SellersController, AdminSellersController],
  providers: [SellerProfilesRepository, SellersService],
  exports: [SellerProfilesRepository, SellersService],
})
export class SellersModule {}
