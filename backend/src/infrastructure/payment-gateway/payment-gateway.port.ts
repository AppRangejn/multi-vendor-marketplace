import type { GATEWAY_RESULT } from '#common/constants/index.js';

export interface ChargeRequest {
  idempotencyKey: string;
  amount: number;
  currency: string;
  reference: string;
}

export type ChargeResult =
  | { status: typeof GATEWAY_RESULT.CAPTURED; providerRef: string }
  | { status: typeof GATEWAY_RESULT.DECLINED; reason: string };

export interface RefundRequest {
  idempotencyKey: string;
  providerRef: string;
  amount: number;
  currency: string;
}

export interface RefundResult {
  providerRef: string;
}

export interface PaymentGateway {
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(request: RefundRequest): Promise<RefundResult>;
}
