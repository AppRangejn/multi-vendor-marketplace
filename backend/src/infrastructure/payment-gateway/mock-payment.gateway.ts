import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GATEWAY_RESULT } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type {
  ChargeRequest,
  ChargeResult,
  PaymentGateway,
  RefundRequest,
  RefundResult,
} from './payment-gateway.port.js';

const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');

const UINT32_RANGE = 0x1_0000_0000;

@Injectable()
export class MockPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(MockPaymentGateway.name);
  private readonly failureRate: number;

  constructor(config: ConfigService<Env, true>) {
    this.failureRate = config.get('PAYMENT_MOCK_FAILURE_RATE', {
      infer: true,
    });
  }

  charge(request: ChargeRequest): Promise<ChargeResult> {
    const hash = digest(`charge:${request.idempotencyKey}`);
    const roll = parseInt(hash.slice(0, 8), 16) / UINT32_RANGE;
    if (roll < this.failureRate) {
      return Promise.resolve({
        status: GATEWAY_RESULT.DECLINED,
        reason: 'card_declined',
      });
    }
    this.logger.log(
      { reference: request.reference, amount: request.amount },
      'Mock charge captured',
    );
    return Promise.resolve({
      status: GATEWAY_RESULT.CAPTURED,
      providerRef: `mock_ch_${hash.slice(0, 24)}`,
    });
  }

  refund(request: RefundRequest): Promise<RefundResult> {
    this.logger.log(
      { providerRef: request.providerRef, amount: request.amount },
      'Mock refund issued',
    );
    return Promise.resolve({
      providerRef: `mock_re_${digest(`refund:${request.idempotencyKey}`).slice(0, 24)}`,
    });
  }
}
