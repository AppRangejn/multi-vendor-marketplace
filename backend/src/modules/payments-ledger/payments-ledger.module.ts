import { Module } from '@nestjs/common';
import { CommissionService } from './services/commission.service.js';

@Module({
  providers: [CommissionService],
  exports: [CommissionService],
})
export class PaymentsLedgerModule {}
