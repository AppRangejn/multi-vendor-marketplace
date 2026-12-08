import { Global, Module } from '@nestjs/common';
import { DI_TOKEN } from '#common/constants/index.js';
import { MockPaymentGateway } from './mock-payment.gateway.js';

@Global()
@Module({
  providers: [
    { provide: DI_TOKEN.PAYMENT_GATEWAY, useClass: MockPaymentGateway },
  ],
  exports: [DI_TOKEN.PAYMENT_GATEWAY],
})
export class PaymentGatewayModule {}
