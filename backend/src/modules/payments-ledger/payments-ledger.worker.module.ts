import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { LedgerSaleHandler } from './handlers/ledger-sale.handler.js';
import { PaymentChargeHandler } from './handlers/payment-charge.handler.js';
import { PaymentRefundHandler } from './handlers/payment-refund.handler.js';
import { PaymentTimeoutJob } from './jobs/payment-timeout.job.js';
import { PayoutSettleJob } from './jobs/payout-settle.job.js';
import { LedgerRepository } from './repositories/ledger.repository.js';
import { PaymentsRepository } from './repositories/payments.repository.js';
import { PayoutsRepository } from './repositories/payouts.repository.js';
import { LedgerService } from './services/ledger.service.js';
import { PaymentsService } from './services/payments.service.js';
import { PayoutsService } from './services/payouts.service.js';

@Module({
  providers: [
    PaymentsRepository,
    PaymentsService,
    LedgerRepository,
    LedgerService,
    PayoutsRepository,
    PayoutsService,
    PaymentChargeHandler,
    PaymentRefundHandler,
    LedgerSaleHandler,
    PaymentTimeoutJob,
    PayoutSettleJob,
  ],
  exports: [PaymentsService, PayoutsService],
})
export class PaymentsLedgerWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly charge: PaymentChargeHandler,
    private readonly refund: PaymentRefundHandler,
    private readonly sale: LedgerSaleHandler,
    private readonly timeout: PaymentTimeoutJob,
    private readonly settle: PayoutSettleJob,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.charge);
    this.registry.register(this.refund);
    this.registry.register(this.sale);
    this.registry.registerJob(this.timeout);
    this.registry.registerJob(this.settle);
  }
}
