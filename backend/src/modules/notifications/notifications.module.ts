import { Module } from '@nestjs/common';
import { AuthModule } from '#modules/auth/auth.module.js';
import { BiddingModule } from '#modules/bidding/bidding.module.js';
import { ProductsModule } from '#modules/products/products.module.js';
import { RealtimeGateway } from './gateways/realtime.gateway.js';
import { RealtimeSnapshotsService } from './services/realtime-snapshots.service.js';

@Module({
  imports: [AuthModule, ProductsModule, BiddingModule],
  providers: [RealtimeSnapshotsService, RealtimeGateway],
})
export class NotificationsModule {}
