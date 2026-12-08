import { Module } from '@nestjs/common';
import { OrdersModule } from '#modules/orders/orders.module.js';
import { AuctionsController } from './controllers/auctions.controller.js';
import { SellerAuctionsController } from './controllers/seller-auctions.controller.js';
import { AuctionsRepository } from './repositories/auctions.repository.js';
import { BidsRepository } from './repositories/bids.repository.js';
import { AuctionsService } from './services/auctions.service.js';
import { BiddingService } from './services/bidding.service.js';

@Module({
  imports: [OrdersModule],
  controllers: [AuctionsController, SellerAuctionsController],
  providers: [
    AuctionsRepository,
    BidsRepository,
    BiddingService,
    AuctionsService,
  ],
  exports: [AuctionsService],
})
export class BiddingModule {}
