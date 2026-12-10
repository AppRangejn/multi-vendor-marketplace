import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  DI_TOKEN,
  DOMAIN_EVENT,
  GATEWAY_RESULT,
  PAYMENT_FAILURE_REASON,
  PAYMENT_RULES,
  PAYMENT_STATUS,
} from '#common/constants/index.js';
import { withTimeout } from '#common/utils/with-timeout.js';
import type { Payment } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { PaymentGateway } from '#infrastructure/payment-gateway/payment-gateway.port.js';
import { PaymentsRepository } from '../repositories/payments.repository.js';

export interface NewPayment {
  orderId: string;
  amount: number;
  currency: string;
}

export interface RefundInstruction {
  refundId: string;
  orderId: string;
  amount: number;
}

export const CHARGE_OUTCOME = {
  CAPTURED: 'captured',
  DECLINED: 'declined',
  SKIPPED: 'skipped',
  VOIDED: 'voided',
} as const;
export type ChargeOutcome =
  (typeof CHARGE_OUTCOME)[keyof typeof CHARGE_OUTCOME];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsRepository,
    private readonly outbox: OutboxWriter,
    @Inject(DI_TOKEN.PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  createPending(tx: PrismaTransactionClient, payment: NewPayment) {
    return this.payments.create(payment, tx);
  }

  async charge(orderId: string): Promise<ChargeOutcome> {
    const payment = await this.payments.findByOrder(orderId);
    if (payment?.status === PAYMENT_STATUS.FAILED && payment.providerRef) {
      await this.voidLateCapture(payment, payment.providerRef);
      return CHARGE_OUTCOME.VOIDED;
    }
    if (!payment || payment.status !== PAYMENT_STATUS.PENDING) {
      return CHARGE_OUTCOME.SKIPPED;
    }

    const result = await withTimeout(
      this.gateway.charge({
        idempotencyKey: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        reference: orderId,
      }),
      PAYMENT_RULES.GATEWAY_TIMEOUT_MS,
      'Payment charge',
    );

    if (result.status === GATEWAY_RESULT.DECLINED) {
      await this.fail(payment, PAYMENT_FAILURE_REASON.DECLINED, result.reason);
      return CHARGE_OUTCOME.DECLINED;
    }

    const captured = await this.prisma.$transaction(async (tx) => {
      const settled = await this.payments.settleIfPending(
        payment.id,
        { status: PAYMENT_STATUS.CAPTURED, providerRef: result.providerRef },
        tx,
      );
      if (settled) {
        await this.outbox.append(tx, {
          type: DOMAIN_EVENT.PAYMENT_CAPTURED,
          aggregateType: AGGREGATE.PAYMENT,
          aggregateId: payment.id,
          payload: {
            paymentId: payment.id,
            orderId,
            amount: payment.amount,
            currency: payment.currency,
            providerRef: result.providerRef,
          },
        });
      }
      return settled;
    });
    if (captured) return CHARGE_OUTCOME.CAPTURED;

    await this.payments.recordLateCapture(payment.id, result.providerRef);
    await this.voidLateCapture(payment, result.providerRef);
    return CHARGE_OUTCOME.VOIDED;
  }

  private async voidLateCapture(
    payment: Payment,
    providerRef: string,
  ): Promise<void> {
    await withTimeout(
      this.gateway.refund({
        idempotencyKey: `void:${payment.id}`,
        providerRef,
        amount: payment.amount,
        currency: payment.currency,
      }),
      PAYMENT_RULES.GATEWAY_TIMEOUT_MS,
      'Payment void',
    );
    this.logger.warn(
      { paymentId: payment.id, orderId: payment.orderId },
      'Charge captured after the payment had already failed, voided it',
    );
  }

  async expireStale(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - PAYMENT_RULES.PENDING_TIMEOUT_MS);
    const stale = await this.payments.findStalePending(
      cutoff,
      PAYMENT_RULES.SWEEP_BATCH_SIZE,
    );
    let expired = 0;
    for (const payment of stale) {
      if (await this.fail(payment, PAYMENT_FAILURE_REASON.TIMEOUT)) expired++;
    }
    if (expired > 0) this.logger.warn({ expired }, 'Expired pending payments');
    return expired;
  }

  async refund(instruction: RefundInstruction): Promise<void> {
    const payment = await this.payments.findByOrder(instruction.orderId);
    if (
      !payment ||
      payment.status !== PAYMENT_STATUS.CAPTURED ||
      !payment.providerRef
    ) {
      this.logger.error(
        { orderId: instruction.orderId, refundId: instruction.refundId },
        'Refund requested for an order without a captured payment',
      );
      return;
    }
    await withTimeout(
      this.gateway.refund({
        idempotencyKey: instruction.refundId,
        providerRef: payment.providerRef,
        amount: instruction.amount,
        currency: payment.currency,
      }),
      PAYMENT_RULES.GATEWAY_TIMEOUT_MS,
      'Payment refund',
    );
  }

  private fail(
    payment: Payment,
    reason: string,
    detail?: string,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const settled = await this.payments.settleIfPending(
        payment.id,
        {
          status: PAYMENT_STATUS.FAILED,
          failureReason: detail ? `${reason}: ${detail}` : reason,
        },
        tx,
      );
      if (settled) {
        await this.outbox.append(tx, {
          type: DOMAIN_EVENT.PAYMENT_FAILED,
          aggregateType: AGGREGATE.PAYMENT,
          aggregateId: payment.id,
          payload: { paymentId: payment.id, orderId: payment.orderId, reason },
        });
      }
      return settled;
    });
  }
}
