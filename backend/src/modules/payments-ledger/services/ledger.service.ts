import { Injectable } from '@nestjs/common';
import {
  CURRENCY,
  LEDGER_ENTRY_TYPE,
  PAYMENT_RULES,
} from '#common/constants/index.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import {
  LedgerRepository,
  payoutEligible,
} from '../repositories/ledger.repository.js';

export interface LedgerItemAmount {
  sellerOrderItemId: string;
  amount: number;
}

export interface SaleRecord {
  sellerId: string;
  sellerOrderId: string;
  commissionAmount: number;
  items: LedgerItemAmount[];
}

export interface RefundRecord {
  sellerId: string;
  sellerOrderId: string;
  items: LedgerItemAmount[];
  commissionReversal: number;
}

export interface SellerBalance {
  currency: string;
  grossSales: number;
  commission: number;
  refunds: number;
  paidOut: number;
  balance: number;
  availableForPayout: number;
  onHold: number;
}

@Injectable()
export class LedgerService {
  constructor(private readonly ledger: LedgerRepository) {}

  recordSale(tx: PrismaTransactionClient, sale: SaleRecord): Promise<void> {
    return this.ledger.append(
      [
        ...sale.items.map((item) => ({
          sellerId: sale.sellerId,
          sellerOrderId: sale.sellerOrderId,
          sellerOrderItemId: item.sellerOrderItemId,
          type: LEDGER_ENTRY_TYPE.SALE,
          amount: item.amount,
          currency: CURRENCY,
        })),
        {
          sellerId: sale.sellerId,
          sellerOrderId: sale.sellerOrderId,
          type: LEDGER_ENTRY_TYPE.COMMISSION,
          amount: -sale.commissionAmount,
          currency: CURRENCY,
        },
      ],
      tx,
    );
  }

  recordRefund(
    tx: PrismaTransactionClient,
    refund: RefundRecord,
  ): Promise<void> {
    return this.ledger.append(
      [
        ...refund.items.map((item) => ({
          sellerId: refund.sellerId,
          sellerOrderId: refund.sellerOrderId,
          sellerOrderItemId: item.sellerOrderItemId,
          type: LEDGER_ENTRY_TYPE.REFUND,
          amount: -item.amount,
          currency: CURRENCY,
        })),
        {
          sellerId: refund.sellerId,
          sellerOrderId: refund.sellerOrderId,
          type: LEDGER_ENTRY_TYPE.COMMISSION_REVERSAL,
          amount: refund.commissionReversal,
          currency: CURRENCY,
        },
      ],
      tx,
    );
  }

  recordPayout(
    tx: PrismaTransactionClient,
    sellerId: string,
    payoutId: string,
    amount: bigint,
  ): Promise<void> {
    return this.ledger.append(
      [
        {
          sellerId,
          payoutId,
          type: LEDGER_ENTRY_TYPE.PAYOUT,
          amount: -amount,
          currency: CURRENCY,
        },
      ],
      tx,
    );
  }

  async balance(sellerId: string, now = new Date()): Promise<SellerBalance> {
    const cutoff = new Date(now.getTime() - PAYMENT_RULES.PAYOUT_HOLD_MS);
    const [totals, balance, availableForPayout] = await Promise.all([
      this.ledger.totalsByType(sellerId),
      this.ledger.sum({ sellerId, payoutId: null }),
      this.ledger.sum({ sellerId, ...payoutEligible(cutoff) }),
    ]);
    const total = (type: keyof typeof totals) => totals[type] ?? 0;
    return {
      currency: CURRENCY,
      grossSales: total(LEDGER_ENTRY_TYPE.SALE),
      commission:
        -total(LEDGER_ENTRY_TYPE.COMMISSION) -
        total(LEDGER_ENTRY_TYPE.COMMISSION_REVERSAL),
      refunds: -total(LEDGER_ENTRY_TYPE.REFUND),
      paidOut: -total(LEDGER_ENTRY_TYPE.PAYOUT),
      balance,
      availableForPayout,
      onHold: balance - availableForPayout,
    };
  }
}
