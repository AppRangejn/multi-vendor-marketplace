import { Module } from '@nestjs/common';
import { SellerFinanceController } from './controllers/seller-finance.controller.js';
import { LedgerRepository } from './repositories/ledger.repository.js';
import { PaymentsRepository } from './repositories/payments.repository.js';
import { PayoutsRepository } from './repositories/payouts.repository.js';
import { CommissionService } from './services/commission.service.js';
import { LedgerService } from './services/ledger.service.js';
import { PaymentsService } from './services/payments.service.js';

@Module({
  controllers: [SellerFinanceController],
  providers: [
    CommissionService,
    PaymentsRepository,
    PaymentsService,
    LedgerRepository,
    LedgerService,
    PayoutsRepository,
  ],
  exports: [CommissionService, PaymentsService, LedgerService],
})
export class PaymentsLedgerModule {}
